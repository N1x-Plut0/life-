// Все картинки — вырезаны напрямую из мудборда (scripts/cut-art.py → public/art). Ничего не перерисовано.
const BASE = `${import.meta.env.BASE_URL}art/`;
export const art = (name: string) => `${BASE}${name}.png`;
export const img = (name: string, cls = '', alt = '') => `<img src="${art(name)}" class="${cls}" alt="${alt}" draggable="false">`;

export type Mood = 'smile' | 'happy' | 'surprised' | 'angry';
export type Kid = 'boy1' | 'boy2' | 'girl1' | 'girl2';

/** Портрет: у героини с эмоциями — отдельные лица, у остальных — голова из полного рисунка. */
export function face(kid: Kid, mood: Mood, cls = 'face') {
  return kid === 'girl1' ? img(`face-${mood}`, cls) : img(`head-${kid}`, cls);
}

export type SceneKind = 'house' | 'school' | 'shop' | 'park' | 'map';
export const sceneImg = (k: SceneKind) => img(`loc-${k}`, 'scene');
