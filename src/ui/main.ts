// Интерфейс по мудборду: главное меню, сцена, карточка персонажа, пузырь событий, журнал, инвентарь, карта, биография.
import './style.css';
import { loadWorld, ensureCountries, regionNeighbors } from '../browser/load';
import { Life } from '../sim/engine';
import { biography } from '../sim/biography';
import { Rng, randomSeed } from '../sim/rng';
import { countryNameRu } from '../sim/generator';
import { incomeLabel } from '../sim/economy';
import type { Dataset } from '../sim/dataset';
import type { Mortality } from '../sim/mortality';
import type { LifeEvent, Sex } from '../sim/types';
import { img, face, sceneImg, art, type Kid, type Mood, type SceneKind } from './art';
import { spots, npcsAt, topics, talk, canTalk, type Npc, type Spot } from '../sim/npc';
import { DESTINATIONS } from '../sim/dilemmas';
import { startTutorial, tutorialDone } from './tutorial';

interface TalkRec { year: number; spot: Spot; npc: string; topic: string }
interface Save { seed: string; gen: { country?: string; year?: number; sex?: Sex }; decisions: { id: string; year: number; choice: string }[]; talks?: TalkRec[]; year: number }
const SAVE_KEY = 'life-sim-save-v1';
const SETTINGS_KEY = 'life-sim-settings-v1';

const app = document.getElementById('app')!;
let ds: Dataset, mort: Mortality;
let life: Life | null = null;
let save: Save | null = null;
let timer: number | undefined;
let lastShownYear = -1;
// прогулка по сцене
let spot: Spot | null = null;
let heroX = 22;
let talkWith: { npc: Npc; reply?: string; fx?: string[] } | null = null;
let outcome: { title: string; lines: string[]; fx: string[] } | null = null;
const SPOT_SCENE: Record<Spot, SceneKind> = { house: 'house', school: 'school', work: 'shop', park: 'park' };
const SPOT_NAME: Record<Spot, string> = { house: 'Дом', school: 'Школа', work: 'Работа', park: 'Парк' };
let settings = { speed: 900, autonomous: false };
const store = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* хранилище недоступно */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* пусто */ } },
};
try { Object.assign(settings, JSON.parse(store.get(SETTINGS_KEY) ?? '{}')); } catch { /* пусто */ }

const ORIGIN = { history: 'история', statistic: 'статистика', estimate: 'оценка', fiction: 'вымысел' } as const;
const h = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

// ——— запуск ———
(async function boot() {
  app.innerHTML = `<div class="loading">Загружаю мир…</div>`;
  ({ ds, mort } = await loadWorld());
  try { save = JSON.parse(store.get(SAVE_KEY) ?? 'null'); } catch { save = null; }
  const urlSeed = location.hash.replace(/^#/, '') || new URLSearchParams(location.search).get('seed');
  if (urlSeed) { await startLife({ seed: urlSeed, gen: {}, decisions: [], year: 0 }); return; }
  menu();
})();

function menu() {
  stop();
  app.innerHTML = `
    <div class="menu">
      ${img('menu-clean', 'menu-img', 'Coin Toss')}
      <div class="menu-title">Coin<br>Toss</div>
      <button class="hot" id="continue" style="left:33.4%;top:35.5%;width:39.1%;height:14.1%" aria-label="Продолжить" ${save ? '' : 'disabled'}></button>
      <button class="hot" id="new" style="left:33.4%;top:51%;width:39.1%;height:12.7%" aria-label="Новая игра"></button>
      <button class="hot" id="settings" style="left:33.4%;top:66.4%;width:39.1%;height:12.6%" aria-label="Настройки"></button>
      <button class="hot" id="quit" style="left:33.4%;top:81.3%;width:39.1%;height:12.5%" aria-label="Выход"></button>
    </div>
    <div class="foot">Continue — продолжить · New Game — новая жизнь · Settings — настройки · Quit — выход</div>`;
  app.querySelector('#continue')!.addEventListener('click', () => save && startLife(save));
  app.querySelector('#new')!.addEventListener('click', () => startLife({ seed: randomSeed(), gen: {}, decisions: [], year: 0 }));
  app.querySelector('#settings')!.addEventListener('click', () => settingsModal(true));
  app.querySelector('#quit')!.addEventListener('click', () => {
    app.innerHTML = `<div class="panel" style="text-align:center;margin-top:60px">${img('el-sign', 'deco-sign')}<h2>До встречи!</h2><button class="pill primary" id="back">Вернуться</button></div>`;
    app.querySelector('#back')!.addEventListener('click', menu);
  });
}

async function startLife(s: Save) {
  stop();
  app.innerHTML = `<div class="loading">Рождается новый человек…</div>`;
  const b = ds.sampleBirth(new Rng(s.seed).fork('birth'), s.gen);
  await ensureCountries(ds, [b.country, ...regionNeighbors(ds, b.country), ...DESTINATIONS]);
  life = new Life(ds, mort, s.seed, s.gen, { autonomous: false });
  save = { ...s, decisions: [...s.decisions], talks: [...(s.talks ?? [])] };
  // восстановление: повторяем годы и решения
  while (life.state.alive && life.state.year < s.year) {
    for (const d of [...life.state.pending]) {
      const rec = s.decisions.find((x) => x.id === d.id && x.year === d.year);
      life.choose(d.id, rec?.choice ?? d.auto);
    }
    replayTalks(life.state.year);
    if (life.state.year >= s.year) break;
    life.step();
  }
  persist();
  spot = null; heroX = 22; talkWith = null;
  render();
  if (!tutorialDone(store)) startTutorial(store);
}

function replayTalks(year: number) {
  if (!life || !save) return;
  for (const t of save.talks ?? []) {
    if (t.year !== year) continue;
    const npc = npcsAt(life, t.spot).find((n) => n.id === t.npc);
    if (npc && canTalk(life, npc)) talk(life, npc, t.topic);
  }
}

function persist() {
  if (!life || !save) return;
  save.year = life.state.year;
  store.set(SAVE_KEY, JSON.stringify(save));
}

// ——— игровой цикл ———
function stop() { if (timer) { clearInterval(timer); timer = undefined; } }
function play() {
  stop();
  timer = window.setInterval(() => { if (!tick()) stop(); render(); }, settings.speed);
  render();
}
function tick(): boolean {
  if (!life || !life.state.alive) return false;
  if (life.state.pending.length) {
    if (!settings.autonomous) return false;
    for (const d of [...life.state.pending]) decide(d.id, d.auto, false);
  }
  life.step();
  talkWith = null; outcome = null;
  if (spot && !spots(life).includes(spot)) spot = null;
  persist();
  return life.state.alive && (settings.autonomous || !life.state.pending.length);
}
function decide(id: string, choice: string, rerender = true) {
  if (!life || !save) return;
  const d = life.state.pending.find((x) => x.id === id);
  if (!d) return;
  save.decisions.push({ id, year: d.year, choice });
  const before = snapshot(); const from = life.state.events.length;
  life.choose(id, choice);
  if (rerender) {
    const opt = d.options.find((o) => o.id === choice);
    const lines = life.state.events.slice(from + 1).map((e) => e.text); const fx = diff(before);
    outcome = lines.length || fx.length ? { title: opt ? opt.label : d.prompt, lines, fx } : null;
  }
  persist();
  if (rerender) render();
}

// ——— внешний вид персонажа (только рисунки из мудборда) ———
function kid(): Kid {
  const c = life!.character;
  const r = new Rng(c.seed + '/look');
  return c.sex === 'F' ? (r.chance(0.5) ? 'girl1' : 'girl2') : r.chance(0.5) ? 'boy1' : 'boy2';
}
function mood(): Mood {
  const st = life!.state;
  const last = st.events[st.events.length - 1];
  if (!st.alive || (last && /Умер|Умерла|Развод|Потерял|Голод|Война|Кризис/.test(last.text))) return 'angry';
  if (last && last.weight >= 3 && /Родил|Свадьба|Поступил/.test(last.text)) return 'surprised';
  return st.stats.happiness > 0.7 ? 'happy' : 'smile';
}
function sceneKind(): SceneKind {
  const st = life!.state; const e = st.economy;
  if (!st.alive || e.employment === 'retired' || st.age >= 70) return 'park';
  if (st.inSchool && st.age >= 6) return 'school';
  if ((e.employment === 'employed' || e.employment === 'self_employed') && !/крестьян|фермер|сельскохоз|скотовод/.test(e.occupation ?? '')) return 'shop';
  return 'house';
}

function currentSpot(): Spot {
  const avail = spots(life!);
  if (spot && avail.includes(spot)) return spot;
  const k = sceneKind();
  const d: Spot = k === 'shop' ? 'work' : k === 'school' ? 'school' : k === 'park' ? 'park' : 'house';
  return avail.includes(d) ? d : 'house';
}
function npcLook(n: Npc): Kid {
  // героя всегда видно: человек того же пола получает другой рисунок
  const mine = kid();
  const pair: Kid[] = n.sex === 'F' ? ['girl1', 'girl2'] : ['boy1', 'boy2'];
  if (pair.includes(mine)) return pair.find((x) => x !== mine)!;
  return pair[new Rng(life!.character.seed + '/npc/' + n.id + n.name).chance(0.5) ? 0 : 1];
}
const sizeFor = (age: number) => (age < 3 ? 0.42 : age < 12 ? 0.42 + (age - 3) * 0.05 : age < 18 ? 0.9 : 1);
function npcSlots(list: Npc[]): number[] {
  const n = list.length; const from = 44, to = 90;
  return list.map((_, i) => (n === 1 ? 66 : from + ((to - from) * i) / (n - 1)));
}

function yearEvents(): LifeEvent[] {
  const st = life!.state;
  const y = !st.alive ? st.events[st.events.length - 1]?.year : st.age === 0 ? st.year : st.year - 1;
  const evs = st.events.filter((e) => e.year === y);
  return (evs.length ? evs : st.events.slice(-1)).sort((a, b) => b.weight - a.weight);
}

// ——— отрисовка ———
function render() {
  if (!life) return;
  const st = life.state; const c = life.character;
  const k = kid(); const m = mood();
  const country = countryNameRu(ds, st.current.country);
  const placeName = st.current.stateName === country ? country : st.current.stateName;
  const evs = yearEvents();
  const income = st.economy.incomePerDay;
  const shownYear = st.alive ? st.year - (st.age > 0 ? 1 : 0) : st.death!.year;
  const shownAge = st.alive ? Math.max(0, st.age - 1) : st.death!.age;
  // В шапке — текущий момент: после «+1 год» возраст и год сразу растут (раньше первый шаг выглядел как «ничего не произошло»).
  const nowAge = st.alive ? st.age : st.death!.age;
  const nowYear = st.alive ? st.year : st.death!.year;
  const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const playing = !!timer;
  const decision = st.pending[0];
  const size = sizeFor(shownAge);
  const here = currentSpot();
  const people = st.alive ? npcsAt(life, here).slice(0, 4) : [];
  const slots = npcSlots(people);

  const flash = shownYear !== lastShownYear; lastShownYear = shownYear;
  const birthY = c.birth.year;
  const speedLbl = settings.speed >= 1500 ? '×1' : settings.speed <= 300 ? '×4' : '×2';
  const dis = decision ? 'disabled title="Сначала сделайте выбор"' : '';
  const showHint = st.alive && st.age >= 3 && st.age < 30 && (save?.talks ?? []).length === 0;
  // журнал: прошлые годы, сгруппированные по году (текущий год — в карточке «Что было»)
  const past = [...st.events].reverse().filter((e) => e.year !== shownYear && (e.weight > 0 || e.year >= shownYear - 2));
  const groups: { y: number; evs: LifeEvent[] }[] = [];
  for (const e of past) { const g = groups[groups.length - 1]; if (g && g.y === e.year) g.evs.push(e); else groups.push({ y: e.year, evs: [e] }); }

  app.innerHTML = `
  <div class="game">
    <header class="topbar panel">
      <div class="who">
        <div class="portrait">${face(k, m)}</div>
        <div class="who-text">
          <div class="name">${h(c.name)}</div>
          <div class="sub">${st.alive ? `<b>${nowAge} ${ageWord(nowAge)}</b> · ${c.birth.day} ${months[c.birth.month - 1]} ${nowYear}` : `<b>${birthY}–${nowYear}</b> · ${nowAge} ${ageWord(nowAge)}`}</div>
          <div class="sub">${h(occupationText())}</div>
        </div>
      </div>
      <div class="stats">
        ${bar('ui-heart', 'ui-bar-red', st.stats.health, 'Здоровье')}
        ${bar('ui-bolt', 'ui-bar-yellow', st.stats.energy, 'Энергия')}
        ${bar('ui-smile', 'ui-bar-green', st.stats.happiness, 'Счастье')}
      </div>
      <div class="chip money" title="Доход семьи в день на человека">${img('ui-dollar', 'chip-ic')}<span><b>${income < 10 ? income.toFixed(2) : Math.round(income)}</b> в день<small>${incomeLabel(income)}</small><small class="world">${worldCompare(income, shownYear)}</small></span></div>
      <nav class="icons">
        <button class="ibtn" id="inv" title="Вещи">${img('ui-backpack')}<span>Вещи</span></button>
        <button class="ibtn" id="map" title="Места жизни">${img('ui-pin')}<span>Места</span></button>
        <button class="ibtn" id="set" title="Настройки">${img('ui-gear')}<span>Настройки</span></button>
        <button class="ibtn" id="menu" title="Главное меню"><i class="burger">☰</i><span>Меню</span></button>
      </nav>
    </header>

    <main class="left">
      <div class="stage" id="stage">${sceneImg(SPOT_SCENE[here])}
        ${st.alive ? people.map((n, i) => `<button class="npc" data-npc="${n.id}" style="left:${slots[i]}%;height:${Math.round(62 * sizeFor(n.age))}%" title="${h(n.name)}">
            <span class="npc-tag">${h(n.name)}${n.role.toLowerCase() === n.name.toLowerCase() ? '' : `<small>${h(n.role)}</small>`}</span>
            ${img('char-' + npcLook(n), 'npc-img', n.name)}
            <span class="npc-talk">${canTalk(life!, n) ? 'Поговорить' : st.age < 3 ? 'ты ещё малыш' : life!.talkedThisYear.has(n.id) ? 'уже говорили' : 'нет времени'}</span>
          </button>`).join('') : ''}
        ${st.alive ? img('char-' + k, 'hero', c.name).replace('class="hero"', `class="hero" id="hero" style="height:${Math.round(62 * size)}%;left:${heroX}%"`) : img('el-sign', 'hero-sign')}
        <div class="place">${img('ui-pin', 'place-ic')}${h(placeName)} · ${st.current.urban ? 'город' : 'деревня'}</div>
        ${st.alive ? `<div class="spots">${spots(life).map((p) => `<button class="spot ${p === here ? 'on' : ''}" data-spot="${p}">${SPOT_NAME[p]}</button>`).join('')}</div>` : ''}
        ${st.alive ? `<div class="free" title="Свободное время в этом году: один разговор — один кружок">${img('el-clock', 'free-ic')}<span class="dots">${'<i class="on"></i>'.repeat(life.actionsLeft)}${'<i></i>'.repeat(Math.max(0, 3 - life.actionsLeft))}</span><span class="free-lbl">свободное время</span></div>` : ''}
      </div>

      <section class="year-card panel ${flash ? 'flash' : ''}">
        <div class="yc-head">
          <div class="mini">${face(k, m, 'face mini-face')}</div>
          <div><div class="yc-title">${st.alive ? (shownAge === 0 && nowAge === 0 ? 'Рождение' : `Что было в ${shownYear}`) : 'Жизнь прожита'}</div>
          <div class="yc-sub">${st.alive ? `${shownYear} · ${shownAge} ${ageWord(shownAge)}` : `${birthY}–${st.death!.year}`}</div></div>
        </div>
        <ul class="yc-list">${evs.map((e) => `<li class="w${e.weight} cat-${e.category}">${h(e.text)}</li>`).join('') || '<li>Обычный год, без особых событий.</li>'}</ul>
        ${showHint ? '<div class="yc-hint">Подсказка: нажми на человека на картинке, чтобы поговорить. Стрелки ← → — ходить.</div>' : ''}
      </section>

      <div class="controls">
        ${st.alive ? `
          <button class="big primary" id="step" ${dis}>+1 год</button>
          <button class="pill ${playing ? 'on' : ''}" id="play" ${dis}>${playing ? '❚❚ Пауза' : '▶ Жить'}</button>
          <button class="pill" id="next" ${dis} title="Перемотать до следующего важного события">▶▶ До важного</button>
          <button class="pill speed" id="speed" title="Скорость режима «Жить»">${speedLbl}</button>
        ` : `<button class="big primary" id="bio">${img('el-star', 'pill-ic')} Биография</button><button class="pill" id="again2">Новая жизнь</button>`}
      </div>
    </main>

    <aside class="panel journal">
      <div class="rel">
        ${mini('Семья', st.stats.family, 'ui-bar-green')}${mini('Друзья', st.stats.friends, 'ui-bar-green')}${mini('Любовь', st.stats.romance, 'ui-bar-red')}${mini('Спокойствие', 1 - st.stats.stress, 'ui-bar-yellow')}
      </div>
      <div class="tag">Журнал жизни</div>
      <div class="entries" id="entries">
        ${groups.map((g) => `<div class="yr">${g.y}<small> · ${Math.max(0, g.y - birthY)} ${ageWord(Math.max(0, g.y - birthY))}</small></div>${g.evs.map((e) => entry(e)).join('')}`).join('') || '<div class="empty">Здесь будет история жизни. Нажми «+1 год».</div>'}
      </div>
      ${img('el-sprig', 'deco-sprig')}
    </aside>

    ${outcome || decision || (talkWith && st.alive) ? `<div class="sheet-bg"><div class="sheet">${outcome ? outcomePanel() : decision ? decisionPanel(decision) : talkPanel()}</div></div>` : ''}
  </div>`;

  on('#again2', () => { store.del(SAVE_KEY); save = null; startLife({ seed: randomSeed(), gen: {}, decisions: [], year: 0 }); });
  on('#inv', () => inventoryModal(0)); on('#map', mapModal); on('#set', () => settingsModal(false));
  on('#menu', () => { stop(); menu(); });
  on('#play', () => (timer ? (stop(), render()) : play()));
  on('#step', () => { stop(); tick(); render(); if (!life!.state.alive) bioModal(); });
  on('#next', () => {
    stop();
    for (let i = 0; i < 130 && life!.state.alive; i++) {
      if (life!.state.pending.length && !settings.autonomous) break;
      const before = life!.state.events.length;
      tick();
      if (life!.state.events.slice(before).some((e) => e.weight >= 2)) break;
    }
    render();
    if (!life!.state.alive) bioModal();
  });
  on('#speed', () => { settings.speed = settings.speed >= 1500 ? 900 : settings.speed > 300 ? 250 : 1600; saveSettings(); if (timer) play(); else render(); });
  on('#bio', bioModal);
  on('#tut', () => startTutorial(store));
  app.querySelectorAll<HTMLButtonElement>('.spot').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); spot = b.dataset.spot as Spot; heroX = 22; talkWith = null; render(); }));
  app.querySelectorAll<HTMLButtonElement>('.npc').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const n = people.find((x) => x.id === b.dataset.npc)!;
    walkTo(slots[people.indexOf(n)] - 9, () => openTalk(n));
  }));
  app.querySelector('#stage')?.addEventListener('click', (e) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    walkTo(((e as MouseEvent).clientX - r.left) / r.width * 100);
  });
  app.querySelectorAll<HTMLButtonElement>('.topic').forEach((b) => b.addEventListener('click', () => {
    if (!talkWith || !life || !save) return;
    const n = talkWith.npc;
    if (!canTalk(life, n)) return;
    save.talks = save.talks ?? [];
    save.talks.push({ year: life.state.year, spot: n.spot, npc: n.id, topic: b.dataset.t! });
    const before = snapshot();
    const reply = talk(life, n, b.dataset.t!);
    talkWith = { npc: n, reply, fx: diff(before) };
    persist(); render();
  }));
  on('#talk-close', () => { talkWith = null; render(); });
  on('#outcome-close', () => { outcome = null; render(); });
  app.querySelector('.sheet-bg')?.addEventListener('click', (e) => { if (e.target === e.currentTarget && (outcome || (talkWith && !life!.state.pending.length))) { outcome = null; talkWith = null; render(); } });
  nearCheck();
  app.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => b.addEventListener('click', () => {
    b.querySelector('img')!.setAttribute('src', art('el-check-on'));
    setTimeout(() => decide(b.dataset.d!, b.dataset.o!), 180);
  }));
  if (!st.alive && playing) { stop(); bioModal(); }
}

const FX: [keyof Life['state']['stats'], string, boolean][] = [
  ['health', 'Здоровье', true], ['happiness', 'Счастье', true], ['stress', 'Стресс', false], ['family', 'Семья', true], ['friends', 'Друзья', true],
  ['romance', 'Любовь', true], ['confidence', 'Уверенность', true], ['skills', 'Знания', true], ['experience', 'Опыт', true], ['energy', 'Энергия', true],
];
function snapshot() { const st = life!.state; return { s: { ...st.stats }, p: st.economy.percentile, sch: life!.character.plannedSchooling, sav: st.economy.savings }; }
function diff(a: ReturnType<typeof snapshot>): string[] {
  const st = life!.state; const out: string[] = [];
  for (const [k, label, good] of FX) {
    const d = st.stats[k] - a.s[k];
    if (Math.abs(d) >= 0.015) out.push(`${(d > 0) === good ? 'up' : 'down'}|${label} ${d > 0 ? '↑' : '↓'}`);
  }
  if (Math.abs(st.economy.percentile - a.p) >= 0.01) out.push(`${st.economy.percentile > a.p ? 'up' : 'down'}|Доход ${st.economy.percentile > a.p ? '↑' : '↓'}`);
  if (st.economy.savings - a.sav >= 0.05) out.push('up|Сбережения ↑'); else if (a.sav - st.economy.savings >= 0.05) out.push('down|Сбережения ↓');
  if (life!.character.plannedSchooling !== a.sch) out.push(`${life!.character.plannedSchooling > a.sch ? 'up' : 'down'}|Шансы учиться дальше ${life!.character.plannedSchooling > a.sch ? '↑' : '↓'}`);
  return out;
}
const fxTags = (fx?: string[]) => (fx?.length ? `<div class="fx">${fx.map((x) => { const [c, t] = x.split('|'); return `<span class="fx-${c}">${h(t)}</span>`; }).join('')}</div>` : '');
function outcomePanel(): string {
  const o = outcome!;
  return `<div class="panel decision talk"><div class="tag">Итог выбора</div><h3>${h(o.title)}</h3>${o.lines.map((l) => `<p class="reply">${h(l)}</p>`).join('') || '<p class="reply">Решено.</p>'}${fxTags(o.fx)}<button class="pill primary" id="outcome-close">Дальше</button></div>`;
}

function talkPanel(): string {
  const n = talkWith!.npc; const L = life!;
  const body = talkWith!.reply
    ? `<p class="reply">${h(talkWith!.reply)}</p>${fxTags(talkWith!.fx)}`
    : canTalk(L, n) ? topics(L, n).map((t) => `<button class="opt topic" data-t="${t.id}">${img('el-check-off', 'box')}<span>${h(t.label)}</span></button>`).join('')
    : `<p class="reply">${L.talkedThisYear.has(n.id) ? 'В этом году вы уже поговорили. Загляни в следующем.' : 'Свободное время в этом году закончилось. Нажми «+1 год».'}</p>`;
  return `<div class="panel decision talk">${img('el-bubble', 'deco-bubble')}<div class="talk-head"><div class="portrait small">${face(npcLook(n), 'smile')}</div><h3>${h(n.name)} <small>· ${n.role.toLowerCase() === n.name.toLowerCase() ? '' : h(n.role) + ', '}${n.age} ${ageWord(n.age)}</small></h3></div>${body}<button class="pill ${talkWith!.reply ? 'primary' : ''}" id="talk-close">${talkWith!.reply ? 'Дальше' : 'Уйти'}</button></div>`;
}
function openTalk(n: Npc) { stop(); talkWith = { npc: n }; render(); }
let walkTimer: number | undefined;
function walkTo(x: number, then?: () => void) {
  x = Math.min(94, Math.max(6, x));
  const hero = document.getElementById('hero');
  if (!hero) return;
  heroX = x; hero.style.left = `${x}%`;
  if (walkTimer) clearTimeout(walkTimer);
  hero.classList.toggle('flip', false);
  walkTimer = window.setTimeout(() => { nearCheck(); then?.(); }, 420);
}
function nearCheck() {
  document.querySelectorAll<HTMLElement>('.npc').forEach((el) => {
    const x = parseFloat(el.style.left);
    el.classList.toggle('near', Math.abs(x - heroX) < 13);
  });
}
function nearestNpc(): HTMLElement | null {
  let best: HTMLElement | null = null; let bd = 13;
  document.querySelectorAll<HTMLElement>('.npc').forEach((el) => { const d = Math.abs(parseFloat(el.style.left) - heroX); if (d < bd) { bd = d; best = el; } });
  return best;
}
window.addEventListener('keydown', (e) => {
  if (!life || !life.state.alive || document.querySelector('.modal-bg, .tut-bg')) return;
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
  if (e.key === 'Escape' && (talkWith || outcome)) { talkWith = null; outcome = null; render(); return; }
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'ф') { walkTo(heroX - 6); e.preventDefault(); }
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'в') { walkTo(heroX + 6); e.preventDefault(); }
  if (/^[1-4]$/.test(e.key)) { const o = document.querySelectorAll<HTMLButtonElement>('.sheet .opt')[Number(e.key) - 1]; if (o) { o.click(); e.preventDefault(); return; } }
  if (document.querySelector('.sheet-bg')) { if (e.key === 'Enter' || e.key === ' ') { document.querySelector<HTMLButtonElement>('#outcome-close, #talk-close')?.click(); e.preventDefault(); } return; }
  if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') { document.querySelector<HTMLButtonElement>('#step')?.click(); e.preventDefault(); return; }
  if (e.key === 'e' || e.key === 'у' || e.key === 'Enter') { nearestNpc()?.click(); }
});

function decisionPanel(d: Life['state']['pending'][number]): string {
  return `<div class="panel decision"><div class="tag">Выбор · ${d.age} ${ageWord(d.age)}</div><h3>${h(d.prompt)}</h3>${d.options.map((o, i) => `<button class="opt" data-d="${d.id}" data-o="${o.id}">${img('el-check-off', 'box')}<span>${h(o.label)}${o.hint ? `<small>${h(o.hint)}</small>` : ''}</span><span class="key">${i + 1}</span></button>`).join('')}<div class="decision-note">Исход не гарантирован: решает и выбор, и случай.</div></div>`;
}
function mini(label: string, v: number, fill: string) {
  return `<div class="mini-bar" title="${label}: ${Math.round(v * 100)}%"><span>${label}</span><div class="track"><div class="fill" style="width:${Math.max(4, Math.round(v * 100))}%;background-image:url(${art(fill)})"></div></div></div>`;
}
/** Доля людей мира с доходом ниже данного (оценка по World Bank PIP, 2017 PPP; узлы 1981, 2000, 2019). */
const WORLD_BELOW: [number, [number, number, number]][] = [
  [2.15, [0.44, 0.29, 0.09]], [3.65, [0.63, 0.50, 0.24]], [6.85, [0.79, 0.70, 0.47]], [10, [0.85, 0.79, 0.62]], [30, [0.95, 0.92, 0.86]], [100, [0.995, 0.99, 0.98]],
];
function worldCompare(x: number, year: number): string {
  const t = year <= 1981 ? 0 : year >= 2019 ? 2 : year <= 2000 ? (year - 1981) / 19 : 1 + (year - 2000) / 19;
  const at = (v: [number, number, number]) => (t <= 1 ? v[0] + (v[1] - v[0]) * t : v[1] + (v[2] - v[1]) * (t - 1));
  const pts: [number, number][] = [[0.5, 0], ...WORLD_BELOW.map(([k, v]) => [k, at(v)] as [number, number]), [1000, 1]];
  let share = 1;
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; share = y0 + (y1 - y0) * (Math.log(x / x0) / Math.log(x1 / x0)); break; }
  }
  share = Math.min(0.99, Math.max(0.01, share));
  return `богаче, чем ${Math.round(share * 100)}% людей мира`;
}

function on(sel: string, fn: () => void) { app.querySelector(sel)?.addEventListener('click', fn); }
function bar(icon: string, fill: string, v: number, label: string) {
  return `<div class="bar" title="${label}: ${Math.round(v * 100)}%">${img(icon, 'bar-ic')}<div class="track"><div class="fill" style="width:${Math.max(4, Math.round(v * 100))}%;background-image:url(${art(fill)})"></div></div><span class="num">${Math.round(v * 100)}%</span></div>`;
}
function ageWord(n: number) { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'год' : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? 'года' : 'лет'; }
function entry(e: LifeEvent) {
  return `<div class="entry w${e.weight} cat-${e.category}">${h(e.text)}<span class="o" title="Откуда запись">${ORIGIN[e.origin]}</span></div>`;
}
function occupationText(): string {
  const st = life!.state; const e = st.economy;
  if (!st.alive) return 'жизнь прожита';
  return ({ child: 'детство', student: 'учёба', employed: e.occupation ?? 'работа', self_employed: 'своё дело', unemployed: 'ищет работу', homemaker: 'дом и семья', retired: 'на пенсии', not_working: 'не работает' } as Record<string, string>)[e.employment] ?? '';
}
function saveSettings() { store.set(SETTINGS_KEY, JSON.stringify(settings)); }

// ——— модальные окна ———
function modal(title: string, body: string, onClose?: () => void) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="panel modal"><button class="close" aria-label="Закрыть">✕</button><div class="tag" style="margin:0 0 10px">${title}</div>${body}</div>`;
  const close = () => { bg.remove(); onClose?.(); };
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  bg.querySelector('.close')!.addEventListener('click', close);
  document.body.appendChild(bg);
  return bg;
}

function inventoryModal(page: number) {
  const st = life!.state; const y = st.alive ? st.year : st.death!.year; const k = kid();
  const items: [string, string][] = [['it-apple', 'Яблоко'], ['it-bread', 'Хлеб'], ['it-bottle', 'Вода'], ['it-flower', 'Цветок']];
  if (st.educationYears > 0) items.push(['it-book', 'Книга'], ['cl-backpack', 'Рюкзак']);
  if (st.flags.internet) items.push(['it-laptop', 'Компьютер']);
  if (st.flags.internet && y >= 2007) items.push(['it-phone', 'Смартфон']);
  if (st.age >= 12 && y >= 1980) items.push(['it-headphones', 'Наушники']);
  items.push(['it-shirt', 'Футболка'], ['cl-tshirt', 'Футболка'], ['cl-striped', 'Полосатая футболка']);
  items.push(k.startsWith('girl') ? ['cl-skirt', 'Юбка'] : ['cl-shorts', 'Шорты'], ['cl-jeans', 'Брюки'], ['cl-sweater', 'Свитер'], ['cl-hoodie', 'Худи'], ['cl-bluehoodie', 'Худи'], ['cl-cap', 'Кепка'], ['cl-bag', 'Сумка']);
  const stars = st.events.filter((e) => e.weight === 3 && e.category !== 'death').length;
  for (let i = 0; i < Math.min(stars, 5); i++) items.push(['it-star', 'Важное событие']);
  const pages = Math.max(1, Math.ceil(items.length / 10));
  page = Math.min(Math.max(0, page), pages - 1);
  const slots = Array.from({ length: 10 }, (_, i) => items[page * 10 + i]);
  const bg = modal('Вещи', `<div class="inv">${slots.map((it) => `<div class="slot" title="${it ? h(it[1]) : ''}">${it ? img(it[0]) : ''}</div>`).join('')}</div>
    <div class="pager"><button id="pl">${img('it-left')}</button><span>${page + 1} / ${pages}</span><button id="pr">${img('it-right')}</button></div>`);
  bg.querySelector('#pl')!.addEventListener('click', () => { bg.remove(); inventoryModal(page - 1); });
  bg.querySelector('#pr')!.addEventListener('click', () => { bg.remove(); inventoryModal(page + 1); });
}

function mapModal() {
  const st = life!.state;
  const places = st.places.map((p, i) => `<div class="inner" style="padding:8px 12px;display:flex;gap:10px;align-items:center">${img('ui-pin', 'pl-ic')}<span><b>${p.year}</b> · ${h(p.stateName)}, ${p.urban ? 'город' : 'деревня'}${i === st.places.length - 1 ? ' — здесь сейчас' : ''}</span></div>`).join('');
  modal('Места жизни', `<div class="mapbox">${sceneImg('map')}</div><div class="places">${places}</div>`);
}

function settingsModal(fromMenu: boolean) {
  const opts = ds.allCountries().map((c) => [c.code, countryNameRu(ds, c.code)] as const).sort((a, b) => a[1].localeCompare(b[1], 'ru'));
  const bg = modal('Настройки', `<div class="settings">
    <label><input type="checkbox" id="auto" ${settings.autonomous ? 'checked' : ''}/> Автономная жизнь: решения принимаются сами, по характеру персонажа</label>
    <label>Скорость: <select id="spd"><option value="1600">медленно</option><option value="900">обычно</option><option value="250">быстро</option></select></label>
    <hr style="border:none;border-top:2px dashed var(--border)">
    <p style="margin:6px 0">Начать особую жизнь (необязательно):</p>
    <label>Seed: <input type="text" id="seed" placeholder="случайный" /></label>
    <label>Страна: <select id="cty"><option value="">случайно, по числу рождений</option>${opts.map(([c, n]) => `<option value="${c}">${h(n)}</option>`).join('')}</select></label>
    <label>Год рождения: <input type="text" id="yr" placeholder="1950–2026" size="8" /></label>
    <label>Пол: <select id="sx"><option value="">случайно</option><option value="F">женский</option><option value="M">мужской</option></select></label>
    <button class="pill primary" id="go">Новая жизнь с этими условиями</button>
    ${fromMenu ? '' : `<button class="pill" id="tut">Пройти обучение ещё раз</button><p class="seed">Seed этой жизни: ${h(life!.character.seed)}</p>`}
  </div>`, () => { if (!fromMenu) render(); });
  (bg.querySelector('#spd') as HTMLSelectElement).value = String(settings.speed >= 1500 ? 1600 : settings.speed <= 300 ? 250 : 900);
  bg.querySelector('#auto')!.addEventListener('change', (e) => { settings.autonomous = (e.target as HTMLInputElement).checked; saveSettings(); });
  bg.querySelector('#spd')!.addEventListener('change', (e) => { settings.speed = Number((e.target as HTMLSelectElement).value); saveSettings(); });
  bg.querySelector('#tut')?.addEventListener('click', () => { bg.remove(); render(); startTutorial(store); });
  bg.querySelector('#go')!.addEventListener('click', () => {
    const v = (id: string) => (bg.querySelector(id) as HTMLInputElement).value.trim();
    const year = Number(v('#yr'));
    const gen = { country: v('#cty') || undefined, year: year >= 1950 && year <= 2026 ? year : undefined, sex: (v('#sx') || undefined) as Sex | undefined };
    bg.remove();
    startLife({ seed: v('#seed') || randomSeed(), gen, decisions: [], year: 0 });
  });
}

function bioModal() {
  const b = biography(life!); const c = b.comparison; const s = life!.character.sex;
  const share = life!.character.seed;
  const bg = modal('Биография', `${img('el-sign', 'deco-sign-r')}<div class="bio">
    <div style="display:flex;gap:14px;align-items:center;margin-bottom:8px"><div class="portrait small">${face(kid(), 'smile')}</div><div><h2 style="margin:0">${h(b.title)}</h2><div class="seed">${b.dates}</div></div></div>
    <div class="compare">
      <div class="inner"><small>Прожил${s === 'F' ? 'а' : ''}</small><b>${Math.floor(c.ageAtDeath)} ${ageWord(Math.floor(c.ageAtDeath))}</b><small>ожидалось для поколения ≈ ${c.cohortE0.toFixed(0)}</small></div>
      <div class="inner"><small>Дольше, чем</small><b>${Math.round(c.outlivedShare * 100)}%</b><small>ровесников в стране</small></div>
      <div class="inner"><small>Учёба</small><b>${c.educationYears} ${ageWord(c.educationYears)}</b><small>в среднем у поколения ${c.cohortEducation.toFixed(1)}</small></div>
      <div class="inner"><small>Доход в конце жизни</small><b>${Math.round(c.incomePercentile * 100)}-й перцентиль</b><small>внутри страны</small></div>
    </div>
    ${b.paragraphs.map((p) => `<p>${h(p)}</p>`).join('')}
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">
      <button class="pill primary" id="again">Новая жизнь</button>
      <button class="pill" id="copy">Скопировать seed этой жизни</button>
    </div></div>`);
  bg.querySelector('#again')!.addEventListener('click', () => { bg.remove(); store.del(SAVE_KEY); save = null; startLife({ seed: randomSeed(), gen: {}, decisions: [], year: 0 }); });
  bg.querySelector('#copy')!.addEventListener('click', async (e) => { try { await navigator.clipboard.writeText(share); (e.target as HTMLElement).textContent = `Скопировано: ${share}`; } catch { (e.target as HTMLElement).textContent = `seed: ${share}`; } });
}

