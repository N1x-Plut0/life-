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
import { ICON, ITEM, P, miniMap, portrait, scene, type Look, type SceneKind } from './art';

interface Save { seed: string; gen: { country?: string; year?: number; sex?: Sex }; decisions: { id: string; year: number; choice: string }[]; year: number }
const SAVE_KEY = 'life-sim-save-v1';
const SETTINGS_KEY = 'life-sim-settings-v1';

const app = document.getElementById('app')!;
let ds: Dataset, mort: Mortality;
let life: Life | null = null;
let save: Save | null = null;
let timer: number | undefined;
let bubbleIdx = 0;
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
    <div class="tag">Главное меню</div>
    <div class="menu">
      ${scene('menu', 960, 560)}
      <div class="content">
        <h1>Life<br>Simulator</h1>
        <button class="mbtn primary" id="continue" ${save ? '' : 'disabled'}>Продолжить</button>
        <button class="mbtn" id="new">Новая игра</button>
        <button class="mbtn" id="settings">Настройки</button>
        <button class="mbtn" id="quit">Выход</button>
      </div>
    </div>
    <div class="foot">Каждая жизнь — случайный человек, родившийся между 1950 и 2026 годом. Страна, семья и судьба — по реальной статистике.</div>`;
  app.querySelector('#continue')!.addEventListener('click', () => save && startLife(save));
  app.querySelector('#new')!.addEventListener('click', () => startLife({ seed: randomSeed(), gen: {}, decisions: [], year: 0 }));
  app.querySelector('#settings')!.addEventListener('click', () => settingsModal(true));
  app.querySelector('#quit')!.addEventListener('click', () => {
    app.innerHTML = `<div class="panel" style="text-align:center;margin-top:60px"><h2>До встречи!</h2><p>Каждая жизнь — одна из миллиардов возможных.</p><button class="mbtn primary" id="back">Вернуться</button></div>`;
    app.querySelector('#back')!.addEventListener('click', menu);
  });
}

async function startLife(s: Save) {
  stop();
  app.innerHTML = `<div class="loading">Рождается новый человек…</div>`;
  const b = ds.sampleBirth(new Rng(s.seed).fork('birth'), s.gen);
  await ensureCountries(ds, [b.country]);
  life = new Life(ds, mort, s.seed, s.gen, { autonomous: false });
  save = { ...s, decisions: [...s.decisions] };
  // восстановление: повторяем годы и решения
  while (life.state.alive && life.state.year < s.year) {
    for (const d of [...life.state.pending]) {
      const rec = s.decisions.find((x) => x.id === d.id && x.year === d.year);
      life.choose(d.id, rec?.choice ?? d.auto);
    }
    if (life.state.year >= s.year) break;
    life.step();
  }
  persist();
  // соседи по региону подгружаются в фоне — для возможной эмиграции
  ensureCountries(ds, regionNeighbors(ds, b.country)).catch(() => {});
  bubbleIdx = 0;
  render();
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
  bubbleIdx = 0;
  persist();
  return life.state.alive && (settings.autonomous || !life.state.pending.length);
}
function decide(id: string, choice: string, rerender = true) {
  if (!life || !save) return;
  const d = life.state.pending.find((x) => x.id === id);
  if (!d) return;
  save.decisions.push({ id, year: d.year, choice });
  life.choose(id, choice);
  persist();
  if (rerender) render();
}

// ——— внешний вид персонажа ———
function look(): Look {
  const c = life!.character; const st = life!.state;
  const r = new Rng(c.seed + '/look');
  const region = ds.country(c.country).region;
  const tones: Record<string, number[]> = {
    sub_saharan_africa: [0, 0, 1, 3, 6], south_asia: [0, 1, 4, 4, 1], middle_east_north_africa: [1, 3, 4, 1, 0],
    east_asia_pacific: [2, 5, 2, 1, 0], america: [2, 3, 3, 2, 1], europe_central_asia: [6, 3, 1, 0, 0],
  };
  const skin = ['#f6dcc4', '#efcda9', '#d9a77d', '#b07a52', '#7d5438'][r.weighted(tones[region] ?? [1, 1, 1, 1, 1])];
  const hair = ['#6b4128', '#4a2f1f', '#2f2420', '#8a5a33', '#c79a5b'][r.weighted(region === 'europe_central_asia' ? [3, 3, 2, 2, 2] : [2, 3, 5, 1, 0])];
  const sex = c.sex;
  const hairStyle = sex === 'F' ? (r.chance(0.3) ? 'bun' : 'long') : st.age > 55 && r.chance(0.4) ? 'bald' : 'short';
  const hp = st.stats.happiness;
  const last = st.events[st.events.length - 1];
  const mood: Look['mood'] = !st.alive ? 'sad' : last && /Умер|Умерла|Развод|Потерял|Война|Голод/.test(last.text) ? 'sad' : hp > 0.72 ? 'happy' : hp < 0.35 ? 'sad' : 'smile';
  return { skin, hair, hairStyle, sex, age: st.age, mood };
}

function sceneKind(): SceneKind {
  const st = life!.state; const e = st.economy;
  if (!st.alive) return 'end';
  if (st.stats.health < 0.22) return 'hospital';
  if (st.inSchool && st.age >= 6) return 'school';
  if (st.age < 6) return st.current.urban ? 'home' : 'village';
  if (e.employment === 'retired' || st.age >= 70) return 'park';
  if (e.employment === 'employed' || e.employment === 'self_employed') {
    if (/крестьян|фермер|сельскохоз|скотовод/.test(e.occupation ?? '')) return 'farm';
    if (/продав|торгов/.test(e.occupation ?? '')) return 'shop';
    return st.current.urban ? (life!.state.year % 2 ? 'city' : 'work') : 'village';
  }
  return st.current.urban ? 'home' : 'village';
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
  const lk = look();
  const country = countryNameRu(ds, st.current.country);
  const placeName = st.current.stateName === country ? country : `${st.current.stateName}`;
  const evs = yearEvents();
  const ev = evs[bubbleIdx % Math.max(1, evs.length)];
  const income = st.economy.incomePerDay;
  const shownYear = st.alive ? st.year - (st.age > 0 ? 1 : 0) : st.death!.year;
  const shownAge = st.alive ? Math.max(0, st.age - 1) : st.death!.age;
  const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const playing = !!timer;
  const decision = st.pending[0];

  app.innerHTML = `
  <div class="game">
    <div>
      <div class="stage">${scene(sceneKind(), 640, 300)}
        <div class="place">${h(placeName)} · ${st.current.urban ? 'город' : 'деревня'}</div>
      </div>

      <div class="hud">
        <div class="panel card">
          <div class="avatar">${portrait(lk)}</div>
          <div class="bars">
            <div style="font-size:20px;font-weight:700">${h(c.name)}<span class="seed"> · ${shownAge} ${ageWord(shownAge)}</span></div>
            ${bar(ICON.heart, 'red', st.stats.health, 'Здоровье')}
            ${bar(ICON.bolt, 'yellow', st.stats.energy, 'Энергия')}
            ${bar(ICON.smile, 'green', st.stats.happiness, 'Счастье')}
          </div>
        </div>
        <div class="panel side">
          <div class="inner chip">${ICON.dollar}<div>${income < 10 ? income.toFixed(2) : Math.round(income)}<small>в день · ${incomeLabel(income)}</small></div></div>
          <div class="inner chip">${ICON.calendar}<div>${c.birth.day} ${months[c.birth.month - 1]} ${shownYear}<small>${h(occupationText())}</small></div></div>
        </div>
      </div>

      <div class="row2">
        <div class="panel inner bubble" id="bubble" title="Следующее событие года">
          <div class="mini">${portrait(lk, 54)}</div>
          <div class="text">${ev ? h(ev.text) : 'Обычный год.'}</div>
          <div class="more">${evs.length > 1 ? `${(bubbleIdx % evs.length) + 1}/${evs.length} ▼` : '▼'}</div>
        </div>
        <div class="panel round-btns">
          <button class="rbtn" id="inv" title="Вещи и достижения">${ICON.backpack}</button>
          <button class="rbtn" id="map" title="Места жизни">${ICON.pin}</button>
          <button class="rbtn" id="set" title="Настройки">${ICON.gear}</button>
        </div>
      </div>

      ${decision ? `<div class="panel decision"><h3>${h(decision.prompt)}</h3>${decision.options.map((o) => `<button class="opt" data-d="${decision.id}" data-o="${o.id}"><span class="box"></span><span>${h(o.label)}${o.hint ? `<small>${h(o.hint)}</small>` : ''}</span></button>`).join('')}</div>` : ''}

      <div class="controls">
        ${st.alive ? `
          <button class="ctrl ${playing ? 'on' : ''}" id="play">${playing ? ICON.pause + 'Пауза' : ICON.play + 'Жить'}</button>
          <button class="ctrl" id="step">${ICON.play}+1 год</button>
          <button class="ctrl" id="next">${ICON.next}До важного</button>
          <button class="ctrl" id="speed">${ICON.fast}${settings.speed <= 300 ? 'Быстро' : settings.speed >= 1500 ? 'Медленно' : 'Обычно'}</button>
        ` : `<button class="ctrl on" id="bio">${ICON.star}Биография</button>`}
        <button class="ctrl" id="menu">Меню</button>
        <span class="seed">seed: ${h(c.seed)}</span>
      </div>
    </div>

    <div class="panel journal">
      <h2>Журнал жизни</h2>
      <div class="entries" id="entries">
        ${[...st.events].reverse().filter((e) => e.weight > 0 || e.year >= shownYear - 1).map(entry).join('')}
      </div>
    </div>
  </div>`;

  on('#bubble', () => { bubbleIdx++; render(); });
  on('#inv', inventoryModal); on('#map', mapModal); on('#set', () => settingsModal(false));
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
  on('#speed', () => { settings.speed = settings.speed >= 1500 ? 900 : settings.speed >= 900 ? 250 : 1600; saveSettings(); if (timer) play(); else render(); });
  on('#bio', bioModal);
  app.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => b.addEventListener('click', () => decide(b.dataset.d!, b.dataset.o!)));
  if (!st.alive && playing) { stop(); bioModal(); }
}

function on(sel: string, fn: () => void) { app.querySelector(sel)?.addEventListener('click', fn); }
function bar(icon: string, cls: string, v: number, label: string) {
  return `<div class="bar" title="${label}: ${Math.round(v * 100)}%">${icon}<div class="track"><div class="fill ${cls}" style="width:${Math.round(v * 100)}%"></div></div></div>`;
}
function ageWord(n: number) { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'год' : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? 'года' : 'лет'; }
function entry(e: LifeEvent) {
  return `<div class="entry w${e.weight} cat-${e.category}"><span class="y">${e.year}</span>${h(e.text)}<span class="o">${ORIGIN[e.origin]}</span></div>`;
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

function inventoryModal() {
  const st = life!.state; const y = st.alive ? st.year : st.death!.year;
  const items: [string, string][] = [['apple', 'Яблоко'], ['bread', 'Хлеб'], ['bottle', 'Вода']];
  if (st.educationYears > 0) items.push(['book', 'Учебник']);
  if (st.degree === 'secondary' || st.degree === 'tertiary' || st.degree === 'postgraduate') items.push(['diploma', 'Аттестат' + (st.degree !== 'secondary' ? ' и диплом' : '')]);
  items.push(['radio', 'Радио']);
  if (y >= 1965 && st.economy.percentile > 0.35) items.push(['tv', 'Телевизор']);
  if (st.age >= 12 && y >= 1980) items.push(['headphones', 'Наушники']);
  if (st.flags.internet) items.push(['laptop', 'Компьютер']);
  if (st.flags.internet && y >= 2000) items.push(['phone', 'Телефон']);
  if (st.partners.some((p) => p.married)) items.push(['ring', 'Кольцо']);
  if (st.economy.housing === 'own') items.push(['key', 'Ключи от дома']);
  if (st.children.length) items.push(['baby', `Дети: ${st.children.length}`]);
  items.push(['shirt', 'Одежда'], ['flower', 'Цветок'], ['bag', 'Сумка'], ['cap', 'Кепка']);
  const stars = st.events.filter((e) => e.weight === 3 && e.category !== 'death').length;
  if (stars) items.push(['star', `Важных событий: ${stars}`]);
  const slots = Array.from({ length: Math.max(10, Math.ceil(items.length / 5) * 5) }, (_, i) => items[i]);
  modal('Вещи и вехи', `<div class="inner inv">${slots.map((it) => `<div class="slot" title="${it ? h(it[1]) : ''}">${it ? (ITEM[it[0]] ?? ICON[it[0] as keyof typeof ICON] ?? '') + `<span class="lbl">${h(it[1])}</span>` : ''}</div>`).join('')}</div><div class="pager">◁ 1 / 1 ▷</div><p class="seed">Вещи отражают эпоху и обстоятельства жизни: телевизор, компьютер или телефон появляются только когда они реально были доступны.</p>`);
}

function mapModal() {
  const st = life!.state;
  const places = st.places.map((p, i) => `<div class="inner" style="padding:8px 12px;display:flex;gap:10px;align-items:center"><span style="width:24px;height:24px;display:inline-block">${ICON.pin}</span><span><b>${p.year}</b> · ${h(p.stateName)}, ${p.urban ? 'город' : 'деревня'}${i === st.places.length - 1 ? ' — здесь сейчас' : ''}</span></div>`).join('');
  modal('Карта и места', `<div class="inner" style="overflow:hidden;border-radius:14px">${miniMap(st.current.urban)}</div><div class="places">${places}</div>`);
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
    <button class="mbtn primary" id="go" style="width:auto">Новая жизнь с этими условиями</button>
  </div>`, () => { if (!fromMenu) render(); });
  (bg.querySelector('#spd') as HTMLSelectElement).value = String(settings.speed >= 1500 ? 1600 : settings.speed <= 300 ? 250 : 900);
  bg.querySelector('#auto')!.addEventListener('change', (e) => { settings.autonomous = (e.target as HTMLInputElement).checked; saveSettings(); });
  bg.querySelector('#spd')!.addEventListener('change', (e) => { settings.speed = Number((e.target as HTMLSelectElement).value); saveSettings(); });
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
  const bg = modal('Биография', `<div class="bio">
    <div style="display:flex;gap:14px;align-items:center;margin-bottom:8px"><div class="avatar" style="width:84px;height:84px">${portrait(look(), 84)}</div><div><h2 style="margin:0">${h(b.title)}</h2><div class="seed">${b.dates}</div></div></div>
    <div class="compare">
      <div class="inner"><small>Прожил${s === 'F' ? 'а' : ''}</small><b>${c.ageAtDeath.toFixed(0)} ${ageWord(Math.floor(c.ageAtDeath))}</b><small>ожидалось для поколения ≈ ${c.cohortE0.toFixed(0)}</small></div>
      <div class="inner"><small>Дольше, чем</small><b>${Math.round(c.outlivedShare * 100)}%</b><small>ровесников в стране</small></div>
      <div class="inner"><small>Учёба</small><b>${c.educationYears} ${ageWord(c.educationYears)}</b><small>в среднем у поколения ${c.cohortEducation.toFixed(1)}</small></div>
      <div class="inner"><small>Доход в конце жизни</small><b>${Math.round(c.incomePercentile * 100)}-й перцентиль</b><small>внутри страны</small></div>
    </div>
    ${b.paragraphs.map((p) => `<p>${h(p)}</p>`).join('')}
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">
      <button class="mbtn primary" id="again" style="width:auto">Новая жизнь</button>
      <button class="mbtn" id="copy" style="width:auto">Скопировать seed этой жизни</button>
    </div></div>`);
  bg.querySelector('#again')!.addEventListener('click', () => { bg.remove(); store.del(SAVE_KEY); save = null; startLife({ seed: randomSeed(), gen: {}, decisions: [], year: 0 }); });
  bg.querySelector('#copy')!.addEventListener('click', async (e) => { try { await navigator.clipboard.writeText(share); (e.target as HTMLElement).textContent = `Скопировано: ${share}`; } catch { (e.target as HTMLElement).textContent = `seed: ${share}`; } });
}

void P;
