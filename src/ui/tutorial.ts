// Обучение: пошаговые подсказки поверх игры. Показывается при первой жизни обязательно.
import { img } from './art';

const KEY = 'coin-toss-tutorial-v1';
type Store = { get(k: string): string | null; set(k: string, v: string): void };
let memoryDone = false; // если хранилище недоступно — помним до перезагрузки

export const tutorialDone = (s: Store) => memoryDone || s.get(KEY) === '1';

const STEPS: { sel: string | null; title: string; text: string }[] = [
  { sel: null, title: 'Добро пожаловать в Coin Toss', text: 'Жребий решает, где, когда и в какой семье ты родишься. Шансы — как в реальном мире: по настоящей статистике рождаемости с 1950 по 2026 год. Дальше — целая жизнь, и в ней много твоих решений.' },
  { sel: '.hud-top', title: 'Это ты', text: 'Портрет, имя и возраст. Полоски — здоровье, энергия и счастье. Справа — доход в день на человека в семье и текущий год.' },
  { sel: '#stage', title: 'Можно ходить', text: 'Стрелки ← → (или A и D) двигают героя. Можно просто кликнуть по месту на картинке. Подойди к человеку и нажми на него — начнётся разговор.' },
  { sel: '.spots', title: 'Места', text: 'Дом, школа, работа, парк. В каждом месте свои люди: родные, учителя, коллеги, друзья и незнакомцы. Места меняются вместе с жизнью.' },
  { sel: '.free', title: 'Свободное время', text: 'Каждый год есть три кружка свободного времени. Один разговор — один кружок. Разговоры понемногу меняют жизнь: можно сдружиться, попросить прибавку, найти работу или встретить любовь.' },
  { sel: '.controls', title: 'Время идёт', text: '«+1 год» — прожить год. «Жить» — годы идут сами, «До важного» — перемотка к следующему крупному событию. Выход и сохранение — через «Меню».' },
  { sel: '.hud-bottom', title: 'События и вещи', text: 'В пузыре — что случилось за год (нажми, чтобы листать). Рюкзак — вещи, метка — где ты жил(а), шестерёнка — настройки.' },
  { sel: null, title: 'Выборы', text: 'Время от времени жизнь ставит выбор: кружок или двор, вуз или работа, остаться или уехать, рискнуть или нет. Исход не гарантирован — как в жизни. Двух одинаковых судеб не бывает.' },
  { sel: '.journal', title: 'Журнал жизни', text: 'Здесь вся история. Метка у записи показывает, откуда она: «история» — реальные события, «статистика» и «оценка» — из данных, «вымысел» — придуманные детали.' },
  { sel: null, title: 'Готово!', text: 'Жизнь начинается. Попробуй подойти к кому-нибудь и поговорить, а потом нажми «+1 год». Повторить обучение можно в настройках.' },
];

export function startTutorial(store: Store) {
  document.querySelector('.tut-bg')?.remove();
  document.querySelector('.tut-box')?.remove();
  const bg = document.createElement('div');
  bg.className = 'tut-bg';
  document.body.appendChild(bg);
  const holder = document.createElement('div');
  holder.className = 'tut-box';
  document.body.appendChild(holder);
  let i = 0;
  const show = () => {
    document.querySelectorAll('.tut-focus').forEach((e) => e.classList.remove('tut-focus'));
    const st = STEPS[i];
    const target = st.sel ? document.querySelector<HTMLElement>(st.sel) : null;
    if (st.sel && !target) { i++; if (i < STEPS.length) show(); else finish(); return; }
    if (target) { target.classList.add('tut-focus'); if (getComputedStyle(target).position === 'static') target.style.position = 'relative'; }
    target?.scrollIntoView({ block: 'center', behavior: 'auto' });
    holder.innerHTML = `<div class="panel tut">${img('el-bubble', 'deco-bubble')}<div class="tag">${i + 1} / ${STEPS.length}</div><h3>${st.title}</h3><p>${st.text}</p>
      <div class="tut-nav"><button class="pill" id="tut-skip">Пропустить</button>${i > 0 ? '<button class="pill" id="tut-back">Назад</button>' : ''}<button class="pill primary" id="tut-next">${i === STEPS.length - 1 ? 'Начать жизнь' : 'Далее'}</button></div></div>`;
    place();
    holder.querySelector('#tut-next')!.addEventListener('click', () => { i++; if (i < STEPS.length) show(); else finish(); });
    holder.querySelector('#tut-back')?.addEventListener('click', () => { i--; show(); });
    holder.querySelector('#tut-skip')!.addEventListener('click', finish);
  };
  // Окно подсказки всегда целиком в видимой области: иначе кнопку «Далее» не достать, а фон блокирует игру.
  const place = () => {
    const st = STEPS[i];
    const target = st.sel ? document.querySelector<HTMLElement>(st.sel) : null;
    const box = holder.querySelector<HTMLElement>('.tut');
    if (!box) return;
    if (target) {
      const r = target.getBoundingClientRect();
      const hgt = box.offsetHeight, wid = box.offsetWidth, W = window.innerWidth, H = window.innerHeight;
      let top: number, left = Math.min(W - wid - 12, Math.max(12, r.left));
      if (r.bottom + 12 + hgt < H) top = r.bottom + 12;
      else if (r.top - 12 - hgt > 0) top = r.top - 12 - hgt;
      else if (r.right + 12 + wid < W) { top = Math.max(12, Math.min(H - hgt - 12, r.top)); left = r.right + 12; }
      else if (r.left - 12 - wid > 0) { top = Math.max(12, Math.min(H - hgt - 12, r.top)); left = r.left - 12 - wid; }
      else { top = H - hgt - 12; left = W - wid - 12; }
      top = Math.max(12, Math.min(H - hgt - 12, top));
      left = Math.max(12, Math.min(W - wid - 12, left));
      box.style.top = `${top}px`; box.style.left = `${left}px`;
    } else box.classList.add('center');
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(); };
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  window.addEventListener('keydown', onKey, true);
  bg.addEventListener('click', () => finish());
  const finish = () => {
    document.querySelectorAll('.tut-focus').forEach((e) => e.classList.remove('tut-focus'));
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    window.removeEventListener('keydown', onKey, true);
    bg.remove(); holder.remove(); memoryDone = true; try { store.set(KEY, '1'); } catch { /* хранилище недоступно */ }
  };
  show();
}
