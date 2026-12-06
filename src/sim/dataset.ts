// Демографическая база: доступ к рядам по стране и году с интерполяцией
// и явной пометкой качества значения (данные / интерполяция / экстраполяция / регион).

import type { Rng } from './rng';

export type Quality = 'data' | 'interpolated' | 'extrapolated' | 'regional' | 'world' | 'estimate' | 'model';

export interface Valued { v: number; q: Quality }

export interface CountryMeta {
  code: string; iso2: string | null; iso3: string | null; name: string;
  region: string; region4: string; landlocked: boolean; lat: number; lon: number;
  religion: string | null; income: string | null;
}

export interface SourceInfo { dataset: string; indicator: string; original: string; url: string; zeroIfMissing: boolean }

export interface WorldData {
  generatedAt: string;
  yearRange: [number, number];
  disasterLastYear: number;
  sources: Record<string, SourceInfo>;
  countries: CountryMeta[];
  birthYears: [number, number];
  births: Record<string, number[]>;
  birthsEstimatedFrom: Record<string, number>;
  regional: Record<string, Record<string, [number, number][]>>;
}

export interface CountryData { code: string; series: Record<string, [number, number][]> }

export type SeriesKey =
  | 'pop' | 'lex' | 'lexF' | 'lexM' | 'u5mr' | 'imr' | 'cbr' | 'tfr' | 'gdp' | 'gini' | 'epov' | 'urban' | 'net'
  | 'schoolM' | 'schoolF' | 'literacy' | 'unemp' | 'marriageF' | 'murder' | 'traffic' | 'suicideM' | 'suicideF'
  | 'mmr' | 'hiv' | 'water' | 'battle'
  | 'quakeAff' | 'quakeDeaths' | 'floodAff' | 'floodDeaths' | 'stormAff' | 'stormDeaths'
  | 'droughtAff' | 'droughtDeaths' | 'epidemicDeaths' | 'tsunamiDeaths';

/** Дата окончания диапазона рождений по ТЗ. */
export const BIRTH_END = { year: 2026, month: 12, day: 5 };

function interp(points: [number, number][], year: number): Valued | null {
  if (!points || points.length === 0) return null;
  if (year <= points[0][0]) return { v: points[0][1], q: year === points[0][0] ? 'data' : 'extrapolated' };
  const last = points[points.length - 1];
  if (year >= last[0]) return { v: last[1], q: year === last[0] ? 'data' : 'extrapolated' };
  // двоичный поиск
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid][0] <= year) lo = mid; else hi = mid; }
  const [y0, v0] = points[lo], [y1, v1] = points[hi];
  if (y0 === year) return { v: v0, q: 'data' };
  return { v: v0 + ((v1 - v0) * (year - y0)) / (y1 - y0), q: 'interpolated' };
}

export class Dataset {
  readonly world: WorldData;
  private countries = new Map<string, CountryData>();
  private meta = new Map<string, CountryMeta>();
  private yearTotals: number[];

  constructor(world: WorldData) {
    this.world = world;
    for (const c of world.countries) this.meta.set(c.code, c);
    const n = world.birthYears[1] - world.birthYears[0] + 1;
    this.yearTotals = new Array(n).fill(0);
    for (const arr of Object.values(world.births)) arr.forEach((b, i) => (this.yearTotals[i] += b));
  }

  addCountry(data: CountryData) { this.countries.set(data.code, data); }
  hasCountry(code: string) { return this.countries.has(code); }
  country(code: string): CountryMeta {
    const m = this.meta.get(code);
    if (!m) throw new Error(`Неизвестная страна: ${code}`);
    return m;
  }
  allCountries(): CountryMeta[] { return this.world.countries; }

  /**
   * Значение ряда для страны и года. Порядок: данные страны → регион → мир.
   * Счётчики катастроф (zeroIfMissing): отсутствие записи = 0, после последнего года — среднее за 20 лет (оценка).
   */
  get(code: string, key: SeriesKey, year: number): Valued | null {
    const c = this.countries.get(code);
    if (!c) throw new Error(`Данные страны ${code} не загружены`);
    const src = this.world.sources[key];
    if (src?.zeroIfMissing) {
      const pts = c.series[key] ?? [];
      const last = this.world.disasterLastYear;
      if (year <= last) {
        const hit = pts.find((p) => p[0] === year);
        return { v: hit ? hit[1] : 0, q: 'data' };
      }
      const from = last - 19;
      const sum = pts.filter((p) => p[0] >= from).reduce((s, p) => s + p[1], 0);
      return { v: sum / 20, q: 'estimate' };
    }
    const own = interp(c.series[key], year);
    if (own) return own;
    const reg = this.world.regional[key]?.[this.country(code).region];
    const r = interp(reg, year);
    if (r) return { v: r.v, q: 'regional' };
    const w = interp(this.world.regional[key]?.world, year);
    return w ? { v: w.v, q: 'world' } : null;
  }

  /** То же, но с обязательным значением по умолчанию (помечается как оценка). */
  val(code: string, key: SeriesKey, year: number, fallback: number): Valued {
    return this.get(code, key, year) ?? { v: fallback, q: 'estimate' };
  }

  num(code: string, key: SeriesKey, year: number, fallback: number): number {
    return this.val(code, key, year, fallback).v;
  }

  /** Число рождений в стране за год (оценка после последнего года данных). */
  births(code: string, year: number): Valued {
    const i = year - this.world.birthYears[0];
    const arr = this.world.births[code];
    const est = year >= (this.world.birthsEstimatedFrom[code] ?? Infinity);
    return { v: arr?.[i] ?? 0, q: est ? 'estimate' : 'data' };
  }

  worldBirths(year: number): number { return this.yearTotals[year - this.world.birthYears[0]] ?? 0; }

  /**
   * Выбор даты и страны рождения пропорционально реальному числу рождений.
   * 2026 год учитывается только до 5 декабря.
   */
  sampleBirth(rng: Rng, opts: { year?: number; country?: string } = {}): { year: number; month: number; day: number; country: string } {
    const [y0, y1] = this.world.birthYears;
    let year = opts.year;
    if (year === undefined) {
      const w: number[] = [];
      for (let y = y0; y <= y1; y++) {
        let b = opts.country ? this.births(opts.country, y).v : this.worldBirths(y);
        if (y === BIRTH_END.year) b *= dayOfYear(BIRTH_END.year, BIRTH_END.month, BIRTH_END.day) / daysInYear(y);
        w.push(b);
      }
      year = y0 + rng.weighted(w);
    }
    let country = opts.country;
    if (!country) {
      const codes = this.world.countries.map((c) => c.code);
      country = codes[rng.weighted(codes.map((c) => this.births(c, year!).v))];
    }
    const maxDay = year === BIRTH_END.year ? dayOfYear(BIRTH_END.year, BIRTH_END.month, BIRTH_END.day) : daysInYear(year);
    const doy = rng.int(1, maxDay);
    const { month, day } = fromDayOfYear(year, doy);
    return { year, month, day, country };
  }
}

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInYear = (y: number) => (isLeap(y) ? 366 : 365);
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function dayOfYear(y: number, m: number, d: number): number {
  let n = d;
  for (let i = 0; i < m - 1; i++) n += MONTH_DAYS[i] + (i === 1 && isLeap(y) ? 1 : 0);
  return n;
}
export function fromDayOfYear(y: number, doy: number): { month: number; day: number } {
  let m = 0;
  while (true) {
    const len = MONTH_DAYS[m] + (m === 1 && isLeap(y) ? 1 : 0);
    if (doy <= len) return { month: m + 1, day: doy };
    doy -= len; m++;
  }
}
