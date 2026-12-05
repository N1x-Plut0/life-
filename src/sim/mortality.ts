// Система смертности: модельные таблицы смертности по стране, году и полу.
//
// Открытых однолетних таблиц смертности для всех стран 1950–2100 в репозитории нет,
// поэтому строим МОДЕЛЬНУЮ таблицу (пометка quality = 'model'), откалиброванную ровно на три
// реальных показателя UN WPP / UN IGME для этой страны, года и пола:
//   • q0  — вероятность умереть до 1 года (младенческая смертность),
//   • 5q0 — вероятность умереть до 5 лет,
//   • e0  — ожидаемая продолжительность жизни при рождении.
// Возраст 5+: закон Гомпертца–Мейкхема μ(x) = c + K·exp(b·(x − 100)) с затухающим «детским» членом.
// Фиксированная точка K = μ(100) ≈ 0.45 отражает корреляцию Стрелера–Милдвана (сходимость
// кривых смертности в старших возрастах). Параметр b подбирается бисекцией под e0.
// Если даже при минимальном b e0 недостижимо (кризисные годы: голод, война, геноцид),
// добавляется равномерная «кризисная» компонента h ко всем возрастам 1+.
// Таблица — средняя для населения. Индивидуальные модификаторы нормированы к среднему 1,
// чтобы не задваивать риски (см. individualRR в engine).

import type { Dataset, Valued } from './dataset';
import type { Sex } from './types';

export const MAX_AGE = 110;
const K = 0.45;
const M = 100;
/** Средняя доля года, прожитая в год смерти (a_x). Для младенцев смерти сконцентрированы в начале года. */
export const A0 = 0.25;

export interface LifeTable {
  q: Float64Array;   // вероятность умереть в течение года в возрасте x (0..MAX_AGE)
  e0: number;        // e0 модели (совпадает с целевым)
  target: { e0: Valued; q0: number; q5: number };
}

function buildQ(q0: number, q5: number, b: number, h: number): Float64Array {
  const q = new Float64Array(MAX_AGE + 1);
  q[0] = q0;
  const q14 = 1 - Math.pow((1 - q5) / (1 - q0), 1 / 4);
  const mu14 = -Math.log(1 - q14);
  for (let x = 1; x <= 4; x++) q[x] = 1 - Math.exp(-(mu14 + h));
  const c = Math.max(0.00015, 0.12 * mu14);
  for (let x = 5; x < MAX_AGE; x++) {
    const juvenile = Math.max(0, mu14 - c) * Math.exp(-0.45 * (x - 4));
    const mu = c + juvenile + K * Math.exp(b * (x + 0.5 - M)) + h;
    q[x] = Math.min(1, 1 - Math.exp(-mu));
  }
  q[MAX_AGE] = 1;
  return q;
}

export function lifeExpectancy(q: ArrayLike<number>): number {
  let l = 1, e = 0;
  for (let x = 0; x <= MAX_AGE; x++) {
    const d = l * q[x];
    e += (l - d) + d * (x === 0 ? A0 : 0.5);
    l -= d;
    if (l <= 1e-12) break;
  }
  return e;
}

export function calibrate(e0: number, q0: number, q5: number): { q: Float64Array; e0: number } {
  q0 = Math.min(Math.max(q0, 0.0008), 0.45);
  q5 = Math.min(Math.max(q5, q0 * 1.02 + 0.0002), 0.7);
  let lo = 0.02, hi = 0.2;
  const eLo = lifeExpectancy(buildQ(q0, q5, lo, 0));
  if (eLo > e0) {
    // кризисная смертность: наращиваем h
    let hLo = 0, hHi = 1;
    for (let i = 0; i < 50; i++) {
      const mid = (hLo + hHi) / 2;
      if (lifeExpectancy(buildQ(q0, q5, lo, mid)) > e0) hLo = mid; else hHi = mid;
    }
    const q = buildQ(q0, q5, lo, (hLo + hHi) / 2);
    return { q, e0: lifeExpectancy(q) };
  }
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (lifeExpectancy(buildQ(q0, q5, mid, 0)) < e0) lo = mid; else hi = mid;
  }
  const q = buildQ(q0, q5, (lo + hi) / 2, 0);
  return { q, e0: lifeExpectancy(q) };
}

/** Соотношение смертности мальчиков и девочек до 5 лет (оценка по UN IGME: у мальчиков ~на 10–15% выше). */
const CHILD_SEX_FACTOR = { M: 1.07, F: 0.93 } as const;

export class Mortality {
  private cache = new Map<string, LifeTable>();
  constructor(private ds: Dataset) {}

  /** Младенческая смертность: данные IMR, иначе доля IMR/U5MR ближайшего года с данными × U5MR. */
  private imr(code: string, year: number, u5: number): number {
    const imr = this.ds.get(code, 'imr', year);
    let v: number;
    if (imr && (imr.q === 'data' || imr.q === 'interpolated')) v = imr.v;
    else {
      const ref = Math.min(Math.max(year, 1960), 2015);
      const i = this.ds.get(code, 'imr', ref), u = this.ds.get(code, 'u5mr', ref);
      const ratio = i && u && u.v > 0 ? Math.min(0.95, i.v / u.v) : 0.75;
      v = u5 * ratio;
    }
    return Math.min(v, u5 * 0.95);
  }

  table(code: string, sex: Sex, year: number): LifeTable {
    const key = `${code}|${sex}|${year}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const e0 = this.ds.val(code, sex === 'F' ? 'lexF' : 'lexM', year, 70);
    const u5 = this.ds.num(code, 'u5mr', year, 40);
    const q5 = (u5 / 1000) * CHILD_SEX_FACTOR[sex];
    const q0 = (this.imr(code, year, u5) / 1000) * CHILD_SEX_FACTOR[sex];
    const { q, e0: model } = calibrate(e0.v, q0, q5);
    const t: LifeTable = { q, e0: model, target: { e0, q0, q5 } };
    this.cache.set(key, t);
    return t;
  }

  /** Вероятность умереть в течение года в возрасте age в календарном году year. */
  q(code: string, sex: Sex, year: number, age: number): number {
    return this.table(code, sex, year).q[Math.min(age, MAX_AGE)];
  }

  /**
   * Когортная ожидаемая продолжительность жизни: проживание реальной последовательности
   * календарных лет (с прогнозами UN WPP для будущего). Именно с ней честно сравнивать персонажа.
   */
  cohortE0(code: string, sex: Sex, birthYear: number): number {
    let l = 1, e = 0;
    for (let x = 0; x <= MAX_AGE; x++) {
      const qx = this.q(code, sex, Math.min(birthYear + x, 2100), x);
      const d = l * qx;
      e += (l - d) + d * (x === 0 ? A0 : 0.5);
      l -= d;
      if (l < 1e-9) break;
    }
    return e;
  }
}
