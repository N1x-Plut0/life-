// Рисунки в стиле мудборда: мягкие формы, карандашная обводка, тёплая палитра.
// Всё — SVG; карандашная фактура накладывается фильтрами #pencil и #grain из index.html.

export const P = {
  ink: '#5b4130', inkSoft: '#8a6a52', paper: '#f8ecd9', panel: '#f3e2c7', border: '#bf9b72',
  sage: '#8aa36a', olive: '#5f7a43', sageLight: '#b9c98f', beige: '#e7cfaa', cream: '#f6ead6', brown: '#9a5f3c',
  brownDark: '#6b4a35', blue: '#7088ad', blueLight: '#9fb4d4', terracotta: '#d9774f', red: '#e06f5e', grey: '#8b8580',
  yellow: '#f1c24f', yellowLight: '#f4d78d', sky: '#bcd3ea', skyTop: '#9fc0e2', grass: '#9cbf6a', roof: '#c9694d',
};

const stroke = `stroke="${P.ink}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;

export interface Look { skin: string; hair: string; hairStyle: 'long' | 'short' | 'bun' | 'bald'; sex: 'F' | 'M'; age: number; mood: 'smile' | 'happy' | 'surprised' | 'sad' }

/** Портрет персонажа (лицо в круге), как в карточке «UI Elements». */
export function portrait(l: Look, size = 120): string {
  const hair = l.age >= 62 ? '#c9c2ba' : l.age >= 50 ? mix(l.hair, '#bdb6ae') : l.hair;
  const baby = l.age < 3;
  const faceR = baby ? 30 : 27;
  const cy = baby ? 66 : 62;
  const hairBack = l.hairStyle === 'long' && !baby
    ? `<path d="M26 60 Q24 24 60 22 Q96 24 94 60 L98 104 Q86 112 76 100 L44 100 Q34 112 22 104 Z" fill="${hair}" ${stroke}/>` : '';
  const hairFront = baby
    ? `<path d="M44 40 Q60 30 76 40 Q70 44 60 42 Q52 44 44 40Z" fill="${hair}" ${stroke}/>`
    : l.hairStyle === 'bald'
      ? `<path d="M34 52 Q36 34 46 32 M86 52 Q84 34 74 32" fill="none" ${stroke}/>`
      : `<path d="M31 64 Q28 30 60 30 Q92 30 89 64 Q84 48 72 44 Q66 52 52 50 Q40 50 36 58 Z" fill="${hair}" ${stroke}/>` +
        (l.hairStyle === 'bun' ? `<circle cx="60" cy="22" r="11" fill="${hair}" ${stroke}/>` : '');
  const eyes = l.mood === 'happy'
    ? `<path d="M47 64 Q51 59 55 64 M65 64 Q69 59 73 64" fill="none" ${stroke}/>`
    : `<ellipse cx="51" cy="64" rx="3.2" ry="4" fill="${P.ink}"/><ellipse cx="69" cy="64" rx="3.2" ry="4" fill="${P.ink}"/>`;
  const mouth = { smile: 'M55 76 Q60 80 65 76', happy: 'M53 74 Q60 84 67 74 Z', surprised: 'M58 77 a2.5 3 0 1 0 5 0 a2.5 3 0 1 0 -5 0', sad: 'M55 79 Q60 75 65 79' }[l.mood];
  const brows = l.mood === 'sad' ? `<path d="M46 56 L55 58 M74 56 L65 58" ${stroke}/>` : '';
  const wrinkles = l.age >= 60 ? `<path d="M42 70 q2 3 0 6 M78 70 q-2 3 0 6" fill="none" stroke="${P.inkSoft}" stroke-width="1.4"/>` : '';
  const beard = l.sex === 'M' && l.age >= 25 && l.age % 3 === 0 ? `<path d="M42 72 Q60 100 78 72 Q72 88 60 88 Q48 88 42 72Z" fill="${hair}" opacity=".85" ${stroke}/>` : '';
  return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" class="pencil-art">
    <circle cx="60" cy="60" r="56" fill="${P.sageLight}" opacity=".55"/>
    ${hairBack}
    <path d="M34 120 Q36 94 60 92 Q84 94 86 120Z" fill="${P.cream}" ${stroke}/>
    <circle cx="60" cy="${cy}" r="${faceR}" fill="${l.skin}" ${stroke}/>
    ${hairFront}${brows}${eyes}
    <circle cx="44" cy="72" r="4.5" fill="#f0a08c" opacity=".6"/><circle cx="76" cy="72" r="4.5" fill="#f0a08c" opacity=".6"/>
    <path d="${mouth}" fill="${l.mood === 'happy' ? '#c9604f' : 'none'}" ${stroke}/>${wrinkles}${beard}
  </svg>`;
}

function mix(a: string, b: string): string {
  const h = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [x, y] = [h(a), h(b)];
  return '#' + x.map((v, i) => Math.round((v + y[i]) / 2).toString(16).padStart(2, '0')).join('');
}

// ——— иконки (как в разделе Icons) ———
export const ICON = {
  heart: `<svg viewBox="0 0 32 32" class="pencil-art"><path d="M16 27 C4 19 3 11 8 7.5 C12 5 15 8 16 10 C17 8 20 5 24 7.5 C29 11 28 19 16 27Z" fill="${P.red}" ${stroke}/></svg>`,
  bolt: `<svg viewBox="0 0 32 32" class="pencil-art"><path d="M18 3 L7 18 H15 L12 29 L25 12 H17 Z" fill="${P.yellow}" ${stroke}/></svg>`,
  smile: `<svg viewBox="0 0 32 32" class="pencil-art"><circle cx="16" cy="16" r="12" fill="${P.yellow}" ${stroke}/><circle cx="12" cy="13" r="1.6" fill="${P.ink}"/><circle cx="20" cy="13" r="1.6" fill="${P.ink}"/><path d="M10.5 18 Q16 24 21.5 18" fill="none" ${stroke}/></svg>`,
  coin: `<svg viewBox="0 0 32 32" class="pencil-art"><circle cx="16" cy="16" r="12" fill="${P.yellow}" ${stroke}/><text x="16" y="22" text-anchor="middle" font-size="16" font-weight="700" fill="${P.brownDark}" font-family="Balsamiq Sans, sans-serif">$</text></svg>`,
  dollar: `<svg viewBox="0 0 24 32" class="pencil-art"><text x="12" y="25" text-anchor="middle" font-size="26" font-weight="700" fill="${P.yellow}" stroke="${P.brownDark}" stroke-width="1.2" font-family="Balsamiq Sans, sans-serif">$</text></svg>`,
  calendar: `<svg viewBox="0 0 32 32" class="pencil-art"><rect x="4" y="7" width="24" height="21" rx="3" fill="${P.blueLight}" ${stroke}/><path d="M4 13 H28" ${stroke}/><path d="M10 4 V9 M22 4 V9" ${stroke}/><path d="M10 18 H22 M10 23 H22 M14 16 V25 M18 16 V25" stroke="${P.ink}" stroke-width="1.4"/></svg>`,
  backpack: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M12 14 Q12 6 20 6 Q28 6 28 14" fill="none" ${stroke}/><rect x="8" y="12" width="24" height="24" rx="7" fill="${P.brown}" ${stroke}/><rect x="13" y="22" width="14" height="10" rx="3" fill="#b8784f" ${stroke}/><path d="M17 26 H23" ${stroke}/></svg>`,
  pin: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M20 36 C11 25 9 20 9 15 A11 11 0 0 1 31 15 C31 20 29 25 20 36Z" fill="${P.red}" ${stroke}/><circle cx="20" cy="15" r="4.5" fill="${P.cream}" ${stroke}/></svg>`,
  gear: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M20 5 l3 4 5-1 1 5 5 2-2 5 3 4-4 3 1 5-5 1-2 5-5-2-4 3-3-4-5 1-1-5-5-2 2-5-3-4 4-3-1-5 5-1 2-5 5 2Z" fill="${P.grey}" ${stroke}/><circle cx="20" cy="20" r="6" fill="${P.panel}" ${stroke}/></svg>`,
  house: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M6 19 L20 7 L34 19" fill="${P.roof}" ${stroke}/><rect x="10" y="18" width="20" height="16" fill="${P.beige}" ${stroke}/><rect x="17" y="24" width="6" height="10" fill="${P.brown}" ${stroke}/></svg>`,
  tree: `<svg viewBox="0 0 40 40" class="pencil-art"><rect x="18" y="24" width="4" height="12" fill="${P.brown}" ${stroke}/><circle cx="20" cy="17" r="11" fill="${P.sage}" ${stroke}/></svg>`,
  book: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M4 10 Q12 7 20 11 Q28 7 36 10 V32 Q28 29 20 33 Q12 29 4 32Z" fill="${P.cream}" ${stroke}/><path d="M20 11 V33" ${stroke}/><path d="M8 15 H16 M8 19 H16 M24 15 H32 M24 19 H32" stroke="${P.blue}" stroke-width="1.6"/></svg>`,
  trophy: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M12 6 H28 V14 Q28 24 20 24 Q12 24 12 14Z" fill="${P.yellow}" ${stroke}/><path d="M12 9 H6 Q6 18 13 18 M28 9 H34 Q34 18 27 18" fill="none" ${stroke}/><path d="M20 24 V30 M13 34 H27 L25 30 H15Z" fill="${P.yellow}" ${stroke}/></svg>`,
  star: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M20 4 L24.5 14.5 L36 15.5 L27 23 L30 34.5 L20 28.5 L10 34.5 L13 23 L4 15.5 L15.5 14.5Z" fill="${P.yellow}" ${stroke}/></svg>`,
  clock: `<svg viewBox="0 0 60 60" class="pencil-art"><circle cx="30" cy="30" r="26" fill="${P.cream}" ${stroke}/><path d="M30 14 V30 L40 36" fill="none" stroke="${P.ink}" stroke-width="3" stroke-linecap="round"/></svg>`,
  sprig: `<svg viewBox="0 0 40 60" class="pencil-art"><path d="M20 58 Q18 30 22 4" fill="none" stroke="${P.olive}" stroke-width="2.4"/>${[10, 22, 34, 46].map((y, i) => `<ellipse cx="${i % 2 ? 28 : 12}" cy="${y}" rx="8" ry="4" transform="rotate(${i % 2 ? -30 : 30} ${i % 2 ? 28 : 12} ${y})" fill="${P.sage}" ${stroke}/>`).join('')}</svg>`,
  play: `<svg viewBox="0 0 20 20"><path d="M6 4 L16 10 L6 16Z" fill="${P.olive}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  pause: `<svg viewBox="0 0 20 20"><rect x="5" y="4" width="3.5" height="12" rx="1" fill="${P.ink}"/><rect x="11.5" y="4" width="3.5" height="12" rx="1" fill="${P.ink}"/></svg>`,
  fast: `<svg viewBox="0 0 24 20"><path d="M3 4 L11 10 L3 16Z M12 4 L20 10 L12 16Z" fill="${P.olive}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  next: `<svg viewBox="0 0 24 20"><path d="M3 4 L13 10 L3 16Z" fill="${P.olive}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/><rect x="15" y="4" width="3.5" height="12" rx="1" fill="${P.ink}"/></svg>`,
  plus: `<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="12" fill="${P.cream}" stroke="${P.ink}" stroke-width="2"/><path d="M15 9 V21 M9 15 H21" stroke="${P.ink}" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  sun: `<svg viewBox="0 0 60 60" class="pencil-art"><circle cx="30" cy="30" r="10" fill="${P.yellow}" ${stroke}/>${Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return `<path d="M${30 + Math.cos(a) * 15} ${30 + Math.sin(a) * 15} L${30 + Math.cos(a) * 22} ${30 + Math.sin(a) * 22}" stroke="${P.yellow}" stroke-width="3" stroke-linecap="round"/>`; }).join('')}</svg>`,
};

// ——— предметы инвентаря ———
export const ITEM: Record<string, string> = {
  apple: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M20 12 Q30 6 34 16 Q36 30 24 34 Q20 32 16 34 Q4 30 6 16 Q10 6 20 12Z" fill="${P.red}" ${stroke}/><path d="M20 12 Q20 6 23 4" fill="none" ${stroke}/><path d="M22 8 Q28 4 30 8 Q26 11 22 8Z" fill="${P.sage}" ${stroke}/></svg>`,
  book: ICON.book.replace(P.cream, P.olive),
  bottle: `<svg viewBox="0 0 40 40" class="pencil-art"><rect x="16" y="3" width="8" height="5" rx="1" fill="${P.blue}" ${stroke}/><path d="M15 8 H25 Q29 12 29 16 V34 Q29 37 26 37 H14 Q11 37 11 34 V16 Q11 12 15 8Z" fill="#dce9f2" ${stroke}/><rect x="11" y="20" width="18" height="8" fill="${P.blueLight}" stroke="${P.ink}" stroke-width="1.5"/></svg>`,
  bread: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M5 26 Q4 14 20 12 Q36 14 35 26 Q20 32 5 26Z" fill="#d79a5a" ${stroke}/><path d="M13 16 L16 22 M20 15 L22 21 M27 16 L28 22" stroke="${P.brownDark}" stroke-width="1.6"/></svg>`,
  flower: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M12 26 H28 L26 37 H14Z" fill="${P.terracotta}" ${stroke}/><path d="M20 26 V18" ${stroke}/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${20 + Math.cos(a * Math.PI / 180) * 5}" cy="${13 + Math.sin(a * Math.PI / 180) * 5}" r="4" fill="${P.blueLight}" ${stroke}/>`).join('')}<circle cx="20" cy="13" r="3" fill="${P.yellow}" ${stroke}/></svg>`,
  laptop: `<svg viewBox="0 0 40 40" class="pencil-art"><rect x="8" y="9" width="24" height="16" rx="2" fill="${P.blue}" ${stroke}/><path d="M4 30 H36 L33 26 H7Z" fill="${P.grey}" ${stroke}/></svg>`,
  headphones: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M8 24 Q8 8 20 8 Q32 8 32 24" fill="none" stroke="${P.ink}" stroke-width="3"/><rect x="5" y="22" width="8" height="12" rx="3" fill="${P.grey}" ${stroke}/><rect x="27" y="22" width="8" height="12" rx="3" fill="${P.grey}" ${stroke}/></svg>`,
  shirt: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M14 6 L6 11 L9 18 L12 16 V34 H28 V16 L31 18 L34 11 L26 6 Q20 11 14 6Z" fill="${P.cream}" ${stroke}/></svg>`,
  phone: `<svg viewBox="0 0 40 40" class="pencil-art"><rect x="12" y="4" width="16" height="32" rx="3" fill="${P.brownDark}" ${stroke}/><rect x="14" y="8" width="12" height="22" rx="1" fill="${P.blue}"/></svg>`,
  radio: `<svg viewBox="0 0 40 40" class="pencil-art"><rect x="5" y="13" width="30" height="20" rx="4" fill="${P.brown}" ${stroke}/><circle cx="14" cy="23" r="5" fill="${P.beige}" ${stroke}/><path d="M24 19 H31 M24 23 H31 M24 27 H31" stroke="${P.ink}" stroke-width="1.6"/><path d="M12 13 L26 5" ${stroke}/></svg>`,
  tv: `<svg viewBox="0 0 40 40" class="pencil-art"><rect x="5" y="9" width="30" height="22" rx="4" fill="${P.brown}" ${stroke}/><rect x="9" y="13" width="18" height="14" rx="3" fill="${P.blueLight}" ${stroke}/><path d="M14 35 L18 31 M26 35 L22 31" ${stroke}/></svg>`,
  ring: `<svg viewBox="0 0 40 40" class="pencil-art"><circle cx="20" cy="24" r="10" fill="none" stroke="${P.yellow}" stroke-width="4"/><circle cx="20" cy="24" r="10" fill="none" stroke="${P.ink}" stroke-width="1.2"/><path d="M16 12 L20 6 L24 12 L20 15Z" fill="${P.blueLight}" ${stroke}/></svg>`,
  key: `<svg viewBox="0 0 40 40" class="pencil-art"><circle cx="13" cy="20" r="7" fill="${P.yellow}" ${stroke}/><path d="M20 20 H35 M30 20 V25 M34 20 V24" ${stroke}/></svg>`,
  diploma: `<svg viewBox="0 0 40 40" class="pencil-art"><rect x="6" y="10" width="28" height="20" rx="3" fill="${P.cream}" ${stroke}/><path d="M11 16 H29 M11 21 H24" stroke="${P.inkSoft}" stroke-width="1.6"/><circle cx="28" cy="27" r="4" fill="${P.red}" ${stroke}/></svg>`,
  baby: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M6 20 H34 Q34 32 20 32 Q6 32 6 20Z" fill="${P.blueLight}" ${stroke}/><circle cx="20" cy="15" r="6" fill="#f3d2b3" ${stroke}/></svg>`,
  bag: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M14 14 Q14 5 20 5 Q26 5 26 14" fill="none" ${stroke}/><path d="M8 13 H32 L30 36 H10Z" fill="${P.beige}" ${stroke}/><path d="M20 19 l2 4 4 .5-3 3 1 4-4-2-4 2 1-4-3-3 4-.5Z" fill="${P.yellow}" stroke="${P.ink}" stroke-width="1.3"/></svg>`,
  cap: `<svg viewBox="0 0 40 40" class="pencil-art"><path d="M6 24 Q6 10 20 10 Q32 10 32 22 Z" fill="${P.grey}" ${stroke}/><path d="M24 22 H38 Q36 27 26 26Z" fill="${P.grey}" ${stroke}/></svg>`,
};

// ——— сцены (как в Maps & Locations) ———
const tree = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-3" y="0" width="6" height="22" fill="${P.brown}" ${stroke}/><circle cx="0" cy="-8" r="16" fill="${P.sage}" ${stroke}/><circle cx="-9" cy="2" r="10" fill="${P.olive}" ${stroke}/><circle cx="9" cy="1" r="10" fill="${P.sage}" ${stroke}/></g>`;
const cloud = (x: number, y: number) => `<g transform="translate(${x} ${y})" opacity=".95"><ellipse cx="0" cy="0" rx="26" ry="12" fill="#fff"/><ellipse cx="18" cy="-8" rx="16" ry="12" fill="#fff"/><ellipse cx="-14" cy="-6" rx="12" ry="9" fill="#fff"/></g>`;
const fence = (x0: number, x1: number, y: number) => `<g>${Array.from({ length: Math.floor((x1 - x0) / 14) }, (_, i) => `<rect x="${x0 + i * 14}" y="${y}" width="6" height="22" rx="1" fill="${P.beige}" stroke="${P.ink}" stroke-width="1.4"/>`).join('')}<path d="M${x0} ${y + 7} H${x1} M${x0} ${y + 15} H${x1}" stroke="${P.ink}" stroke-width="1.4"/></g>`;
const flowers = (x0: number, x1: number, y: number, seed = 1) => Array.from({ length: Math.floor((x1 - x0) / 18) }, (_, i) => {
  const c = [P.yellow, P.blueLight, '#f3a6a0', '#fff'][(i * 7 + seed) % 4];
  return `<circle cx="${x0 + i * 18 + ((i * 13 + seed) % 9)}" cy="${y + ((i * 5 + seed) % 8)}" r="3.2" fill="${c}" stroke="${P.ink}" stroke-width=".9"/>`;
}).join('');

function sky(w: number, h: number) {
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.skyTop}"/><stop offset="1" stop-color="${P.sky}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#sky)"/>${cloud(70, 40)}${cloud(w - 90, 34)}`;
}
const ground = (w: number, h: number, y: number) => `<path d="M0 ${y} Q${w / 3} ${y - 14} ${w / 2} ${y - 4} T${w} ${y - 6} V${h} H0Z" fill="${P.grass}" stroke="${P.olive}" stroke-width="2"/>`;

function houseShape(x: number, y: number, wall: string, roof: string, floors = 1) {
  const h = 46 * floors;
  return `<g transform="translate(${x} ${y})"><path d="M-8 ${-h} L42 ${-h - 34} L92 ${-h}Z" fill="${roof}" ${stroke}/><rect x="0" y="${-h}" width="84" height="${h}" fill="${wall}" ${stroke}/>
  ${Array.from({ length: floors }, (_, f) => `<rect x="10" y="${-h + 10 + f * 46}" width="18" height="16" fill="${P.blueLight}" ${stroke}/><rect x="56" y="${-h + 10 + f * 46}" width="18" height="16" fill="${P.blueLight}" ${stroke}/>`).join('')}
  <rect x="34" y="-26" width="16" height="26" rx="2" fill="${P.brown}" ${stroke}/></g>`;
}

export type SceneKind = 'home' | 'village' | 'school' | 'work' | 'shop' | 'park' | 'hospital' | 'city' | 'farm' | 'menu' | 'end';

export function scene(kind: SceneKind, w = 640, h = 300): string {
  const base = h - 50;
  let body = '';
  switch (kind) {
    case 'menu':
      body = `${ground(w, h, base)}${tree(40, base - 20, 1.3)}${tree(w - 50, base - 30, 1.5)}${houseShape(70, base, P.beige, P.roof, 2)}${houseShape(w - 170, base, P.cream, P.terracotta, 2)}${fence(0, 140, base - 10)}${fence(w - 120, w, base - 10)}${flowers(0, w, base + 18)}${flowers(0, w, base + 34, 3)}`;
      break;
    case 'home': case 'village':
      body = `${ground(w, h, base)}${tree(80, base - 30, 1.4)}${tree(w - 90, base - 30, 1.5)}${houseShape(w / 2 - 42, base, kind === 'village' ? P.beige : P.cream, P.roof, 1)}${fence(130, w / 2 - 50, base - 12)}${fence(w / 2 + 52, w - 130, base - 12)}<path d="M${w / 2 - 10} ${base} L${w / 2 - 30} ${h} H${w / 2 + 30} L${w / 2 + 10} ${base}Z" fill="${P.beige}" stroke="${P.ink}" stroke-width="1.4"/>${flowers(0, w, base + 20, 2)}`;
      break;
    case 'farm':
      body = `${ground(w, h, base - 30)}${Array.from({ length: 7 }, (_, i) => `<path d="M0 ${base - 10 + i * 12} Q${w / 2} ${base - 18 + i * 12} ${w} ${base - 10 + i * 12}" stroke="${i % 2 ? P.olive : '#c9a46a'}" stroke-width="5" fill="none"/>`).join('')}${houseShape(w - 160, base - 30, P.beige, P.brown, 1)}${tree(60, base - 50, 1.3)}`;
      break;
    case 'school':
      body = `${ground(w, h, base)}${tree(60, base - 30, 1.4)}${tree(w - 60, base - 30, 1.4)}<g transform="translate(${w / 2 - 110} ${base})"><rect x="0" y="-100" width="220" height="100" fill="${P.beige}" ${stroke}/><path d="M-10 -100 L110 -150 L230 -100Z" fill="${P.roof}" ${stroke}/><circle cx="110" cy="-118" r="13" fill="${P.cream}" ${stroke}/><path d="M110 -126 V-118 L116 -114" ${stroke}/>${[20, 60, 140, 180].map((x) => `<rect x="${x}" y="-80" width="22" height="22" fill="${P.blueLight}" ${stroke}/>`).join('')}<rect x="92" y="-48" width="36" height="48" fill="${P.blue}" ${stroke}/></g>${flowers(0, w, base + 20)}`;
      break;
    case 'shop': case 'work':
      body = `${ground(w, h, base)}${tree(70, base - 30, 1.3)}${tree(w - 70, base - 30, 1.3)}<g transform="translate(${w / 2 - 100} ${base})"><rect x="0" y="-110" width="200" height="110" fill="${P.cream}" ${stroke}/>${Array.from({ length: 8 }, (_, i) => `<path d="M${i * 25} -110 h25 v22 q-12.5 10 -25 0Z" fill="${i % 2 ? '#fff' : P.red}" ${stroke}/>`).join('')}<rect x="20" y="-70" width="60" height="40" fill="${P.blueLight}" ${stroke}/><rect x="120" y="-60" width="40" height="60" fill="${P.brown}" ${stroke}/>${kind === 'shop' ? `<rect x="70" y="-150" width="60" height="38" rx="4" fill="${P.beige}" ${stroke}/><path d="M82 -140 h6 l5 14 h22 l4 -10 h-28" fill="none" ${stroke}/>` : `<rect x="70" y="-150" width="60" height="38" rx="4" fill="${P.beige}" ${stroke}/><path d="M84 -126 h32 M84 -136 h32" ${stroke}/>`}</g>`;
      break;
    case 'park':
      body = `${ground(w, h, base)}${tree(110, base - 40, 1.8)}${tree(w - 150, base - 40, 2)}${tree(w / 2, base - 70, 1.2)}<g transform="translate(${w / 2 - 50} ${base - 10})"><rect x="0" y="0" width="100" height="10" fill="${P.brown}" ${stroke}/><rect x="0" y="-22" width="100" height="10" fill="${P.brown}" ${stroke}/><path d="M8 10 V26 M92 10 V26" ${stroke}/></g><g transform="translate(${w - 60} ${base})"><path d="M0 0 V-90" stroke="${P.ink}" stroke-width="4"/><rect x="-9" y="-108" width="18" height="20" rx="3" fill="${P.yellowLight}" ${stroke}/></g>${flowers(0, w, base + 22, 4)}`;
      break;
    case 'hospital':
      body = `${ground(w, h, base)}${tree(60, base - 30, 1.3)}<g transform="translate(${w / 2 - 110} ${base})"><rect x="0" y="-120" width="220" height="120" fill="#fbf4ea" ${stroke}/><rect x="90" y="-110" width="40" height="40" rx="4" fill="#fff" ${stroke}/><path d="M110 -102 V-78 M98 -90 H122" stroke="${P.red}" stroke-width="7" stroke-linecap="round"/>${[16, 56, 150, 190].map((x) => `<rect x="${x}" y="-60" width="22" height="22" fill="${P.blueLight}" ${stroke}/>`).join('')}<rect x="92" y="-44" width="36" height="44" fill="${P.blue}" ${stroke}/></g>`;
      break;
    case 'city':
      body = `${ground(w, h, base)}${[20, 120, 230, 340, 450, 540].map((x, i) => `<rect x="${x}" y="${base - 80 - (i * 37) % 70}" width="80" height="${80 + (i * 37) % 70}" fill="${[P.beige, P.cream, '#e7d3c0', P.blueLight][i % 4]}" ${stroke}/>${Array.from({ length: 3 }, (_, k) => `<rect x="${x + 12 + k * 22}" y="${base - 60}" width="12" height="14" fill="${P.blueLight}" stroke="${P.ink}" stroke-width="1.4"/>`).join('')}`).join('')}${tree(90, base - 10, 0.9)}${tree(w - 40, base - 10, 0.9)}`;
      break;
    case 'end':
      body = `${ground(w, h, base)}${tree(w / 2, base - 60, 2.2)}<g transform="translate(${w - 140} ${base - 30})"><path d="M0 0 V70" stroke="${P.brown}" stroke-width="7"/><path d="M-50 -14 H50 L66 0 L50 14 H-50Z" fill="${P.beige}" ${stroke}/></g>${flowers(0, w, base + 20, 5)}`;
      break;
  }
  const sunEl = kind === 'end' ? '' : `<g transform="translate(${w / 2 - 170} 18)">${ICON.sun.replace('<svg ', '<svg width="56" height="56" ')}</g>`;
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" class="scene pencil-art">${sky(w, h)}${kind === 'menu' ? sunEl : ''}${body}</svg>`;
}

/** Мини-карта места жизни (как первая плитка Maps & Locations). */
export function miniMap(urban: boolean): string {
  const w = 320, h = 200;
  return `<svg viewBox="0 0 ${w} ${h}" class="pencil-art"><rect width="${w}" height="${h}" fill="${P.grass}"/>
    <path d="M0 120 Q80 100 140 130 T320 110" stroke="#a6a09a" stroke-width="16" fill="none"/><path d="M0 120 Q80 100 140 130 T320 110" stroke="#fff" stroke-width="1.6" stroke-dasharray="8 8" fill="none"/>
    <path d="M150 0 V200" stroke="#a6a09a" stroke-width="14"/>
    <ellipse cx="240" cy="60" rx="40" ry="24" fill="${P.blueLight}" ${stroke}/>
    ${[[30, 50], [70, 160], [200, 170], [280, 160]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.35)">${houseShape(0, 0, P.cream, P.roof, 1)}</g>`).join('')}
    ${[[20, 20], [110, 40], [100, 180], [300, 30], [190, 90]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.5)">${tree(0, 0)}</g>`).join('')}
    ${urban ? `<rect x="40" y="70" width="40" height="30" fill="${P.beige}" ${stroke}/><rect x="180" y="20" width="30" height="40" fill="${P.cream}" ${stroke}/>` : ''}
    <g transform="translate(130 60)">${ICON.pin.replace('<svg ', '<svg width="34" height="34" ')}</g></svg>`;
}
