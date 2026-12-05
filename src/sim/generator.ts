// Генератор персонажа и семьи.
// Всё, что можно, берётся из статистики страны и года рождения; остальное — помеченные оценки
// или вымышленные (fiction) детали. Пол, страна и доход НЕ определяют характер (правило 9 ТЗ).

import type { Dataset } from './dataset';
import type { Mortality } from './mortality';
import type { Rng } from './rng';
import type { Character, Family, Household, Parent, Person, Personality, Sex } from './types';
import { NAMES, cultureFor } from '../data/names';
import { DEFAULT_SRB, HISTORICAL_STATES, LANGUAGE, REGION_LANGUAGE, SEX_RATIO_AT_BIRTH, germanState } from '../data/world-facts';
import { agricultureShare } from './economy';
import { clamp, lerp, normInv, truncatedShift } from './math';

export interface GenerateOptions { year?: number; country?: string; sex?: Sex }

function interpTable(points: [number, number][], year: number): number {
  if (year <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (year <= points[i][0]) {
      const [y0, v0] = points[i - 1], [y1, v1] = points[i];
      return v0 + ((v1 - v0) * (year - y0)) / (y1 - y0);
    }
  }
  return points[points.length - 1][1];
}

export function stateName(code: string, year: number, countryName: string, r = 0.5): string {
  if (code === 'deu') return germanState(year, r);
  const st = HISTORICAL_STATES.find((s) => s.codes.includes(code) && year >= s.from && year <= s.to);
  if (!st) return countryName;
  return st.part?.[code] ? `${st.part[code]}, ${st.name}` : st.name;
}

export function countryNameRu(ds: Dataset, code: string): string {
  const m = ds.country(code);
  if (m.iso2) {
    try { return new Intl.DisplayNames(['ru'], { type: 'region' }).of(m.iso2) ?? m.name; } catch { /* нет ICU */ }
  }
  return m.name;
}

export function languageName(lang: string): string {
  try { return new Intl.DisplayNames(['ru'], { type: 'language' }).of(lang) ?? lang; } catch { return lang; }
}

/** Ожидаемые годы обучения поколения: данные IHME по 25–34-летним в год, когда поколению ~30. */
export function cohortSchooling(ds: Dataset, code: string, sex: Sex, birthYear: number): number {
  return ds.num(code, sex === 'F' ? 'schoolF' : 'schoolM', birthYear + 30, 8);
}

/** Индивидуальные годы обучения: усечённое нормальное распределение, среднее = статистика когорты. */
export function sampleSchooling(mean: number, z: number): number {
  const sd = Math.min(4, 0.7 * mean + 1.2);
  const shift = truncatedShift(mean, sd);
  return clamp(Math.round(shift + sd * z), 0, 22);
}

function personName(rng: Rng, culture: string, sex: Sex, birthYear: number, surname?: string): { given: string; surname: string; full: string } {
  const set = NAMES[culture] ?? NAMES.anglo;
  const modern = birthYear >= 1985;
  const pool = sex === 'M' ? (modern && set.maleModern) || set.male : (modern && set.femaleModern) || set.female;
  const given = rng.pick(pool);
  let sur = surname ?? rng.pick(set.surnames);
  if (sex === 'F' && set.femaleSurname) sur = set.femaleSurname(sur);
  const surnameFirst = ['chinese', 'korean', 'japanese', 'vietnamese'].includes(culture);
  return { given, surname: sur, full: surnameFirst ? `${sur} ${given}` : `${given} ${sur}` };
}

/** Убирает женское окончание фамилии, чтобы передать её мужчине. */
function baseSurname(s: string): string {
  return s.replace(/(ова|ева|ёва|ина|ына)$/, (m) => m.slice(0, -1)).replace(/ская$/, 'ский').replace(/цкая$/, 'цкий');
}

/** Доля детей, рождённых вне пары (мать-одиночка), по региону и году. Качество: estimate. */
function singleMotherShare(region: string, year: number): number {
  const t = clamp((year - 1950) / 70, 0, 1);
  const table: Record<string, [number, number]> = {
    america: [0.08, 0.25], sub_saharan_africa: [0.14, 0.2], europe_central_asia: [0.05, 0.15],
    east_asia_pacific: [0.03, 0.06], south_asia: [0.03, 0.04], middle_east_north_africa: [0.02, 0.04],
  };
  const [a, b] = table[region] ?? [0.06, 0.12];
  return lerp(a, b, t);
}

/** Доля домохозяйств с бабушками/дедушками (расширенная семья). Качество: estimate (Pew Research 2019). */
function extendedShare(region: string): number {
  return ({ south_asia: 0.45, sub_saharan_africa: 0.4, middle_east_north_africa: 0.35, east_asia_pacific: 0.3, america: 0.2, europe_central_asia: 0.1 } as Record<string, number>)[region] ?? 0.2;
}

const JOBS = {
  farm: [['крестьянин', 'крестьянка'], ['фермер', 'фермерша'], ['сельскохозяйственный рабочий', 'сельскохозяйственная работница'], ['скотовод', 'скотовод']],
  high: [['инженер', 'инженер'], ['врач', 'врач'], ['учитель', 'учительница'], ['бухгалтер', 'бухгалтер'], ['юрист', 'юрист'], ['программист', 'программистка'], ['научный сотрудник', 'научная сотрудница'], ['архитектор', 'архитектор'], ['менеджер', 'менеджер'], ['экономист', 'экономист']],
  mid: [['медбрат', 'медсестра'], ['техник', 'техник'], ['офисный служащий', 'офисная служащая'], ['продавец', 'продавщица'], ['полицейский', 'полицейская'], ['электрик', 'электрик'], ['водитель', 'водитель'], ['воспитатель', 'воспитательница'], ['механик', 'механик'], ['мастер на заводе', 'мастер на фабрике']],
  low: [['рабочий на заводе', 'работница на фабрике'], ['строитель', 'строительница'], ['уличный торговец', 'уличная торговка'], ['грузчик', 'упаковщица'], ['уборщик', 'уборщица'], ['портной', 'швея'], ['разнорабочий', 'домработница'], ['водитель', 'кухонная работница'], ['ремесленник', 'ремесленница'], ['охранник', 'прачка']],
} as const;

export function occupationFor(rng: Rng, opts: { educationYears: number; urban: boolean; agriShare: number; sex: Sex; year: number }): string {
  const { educationYears: e, urban, agriShare, sex } = opts;
  const i = sex === 'M' ? 0 : 1;
  const farmP = clamp(agriShare * (urban ? 0.25 : 1.6), 0, 0.95);
  if (rng.chance(farmP)) return rng.pick(JOBS.farm)[i];
  if (e >= 15) return rng.pick(JOBS.high)[i];
  if (e >= 11) return rng.pick(JOBS.mid)[i];
  return rng.pick(JOBS.low)[i];
}

export function generateCharacter(ds: Dataset, mort: Mortality, rng: Rng, opts: GenerateOptions = {}): Character {
  const r = rng.fork('birth');
  const birth = ds.sampleBirth(r, { year: opts.year, country: opts.country });
  const code = birth.country;
  const meta = ds.country(code);
  const year = birth.year;

  const srb = SEX_RATIO_AT_BIRTH[code] ? interpTable(SEX_RATIO_AT_BIRTH[code], year) : DEFAULT_SRB;
  const sex: Sex = opts.sex ?? (r.chance(srb / (1 + srb)) ? 'M' : 'F');

  const urbanShare = ds.num(code, 'urban', year, 40) / 100;
  const urban = r.chance(urbanShare);
  const st = stateName(code, year, countryNameRu(ds, code), r.next());

  // ——— семья ———
  const f = rng.fork('family');
  const tfr = ds.num(code, 'tfr', year, 3);
  const siblingsTotal = f.poisson(tfr); // размер-смещённое распределение: у ребёнка в среднем больше братьев/сестёр, чем TFR−1
  const birthOrder = f.int(1, siblingsTotal + 1);
  const spacing = tfr > 4 ? 2.4 : 3.3;
  const marriageF = ds.num(code, 'marriageF', year, 22);
  const firstBirth = clamp(f.normal(marriageF + 1.5, 3), 15, 38);
  const motherAge = Math.round(clamp(firstBirth + (birthOrder - 1) * spacing + f.normal(0, 0.8), 15, 46));
  const fatherAge = Math.round(clamp(motherAge + f.normal(3.5, 3.5), 17, 70));

  const percentile = f.next(); // перцентиль дохода по определению равномерен
  const zInc = normInv(percentile);
  const parentSchool = (s: Sex) => sampleSchooling(ds.num(code, s === 'F' ? 'schoolF' : 'schoolM', year, 6), 0.6 * zInc + 0.8 * f.normal());
  const agri = agricultureShare(ds.num(code, 'gdp', year, 5000));

  const culture = cultureFor(code, meta.region);
  const fatherName = personName(f, culture, 'M', year - fatherAge);
  const motherName = personName(f, culture, 'F', year - motherAge);

  const mk = (role: 'mother' | 'father', age: number, nm: string): Parent => {
    const s: Sex = role === 'mother' ? 'F' : 'M';
    const ed = parentSchool(s);
    return {
      role, name: nm, sex: s, birthYear: year - age, alive: true, rr: 1, educationYears: ed, present: true,
      occupation: role === 'mother' && f.chance(0.25) ? 'домохозяйка' : occupationFor(f, { educationYears: ed, urban, agriShare: agri, sex: s, year }),
    };
  };
  const mother = mk('mother', motherAge, motherName.full);
  const father = mk('father', fatherAge, fatherName.full);

  let household: Household = 'two_parents';
  const sm = singleMotherShare(meta.region, year);
  const roll = f.next();
  if (roll < sm) { household = 'single_mother'; father.present = false; }
  else if (roll < sm * 1.1) { household = 'single_father'; mother.present = false; }
  const extendedHousehold = f.chance(extendedShare(meta.region));
  if (household === 'two_parents' && extendedHousehold) household = 'extended';

  // Старшие братья/сёстры: выжили ли они до рождения персонажа — по таблицам смертности.
  const siblings: Person[] = [];
  for (let i = 1; i < birthOrder; i++) {
    const by = Math.round(year - (birthOrder - i) * spacing + f.normal(0, 0.7));
    const ss: Sex = f.chance(0.512) ? 'M' : 'F';
    let alive = true, deathYear: number | undefined;
    for (let y = by; y < year && alive; y++) {
      if (f.chance(mort.q(code, ss, Math.max(y, 1950), y - by))) { alive = false; deathYear = y; }
    }
    siblings.push({ name: personName(f, culture, ss, by, baseSurname(fatherName.surname)).given, sex: ss, birthYear: by, alive, deathYear, rr: 1 });
  }
  const plannedSiblings: number[] = [];
  for (let i = birthOrder + 1; i <= siblingsTotal + 1; i++) {
    const by = Math.round(year + (i - birthOrder) * spacing + f.normal(0, 0.7));
    if (by - mother.birthYear <= 47 && by > year) plannedSiblings.push(by);
  }

  const family: Family = {
    household, mother, father, siblings, birthOrder, plannedSiblings,
    relationship: clamp(f.normal(0.65, 0.18), 0.05, 1), extendedHousehold,
  };

  // ——— имя персонажа ———
  const n = rng.fork('name');
  const surnameSource = household === 'single_mother' ? baseSurname(motherName.surname) : baseSurname(fatherName.surname);
  const own = personName(n, culture, sex, year, surnameSource);

  const p = rng.fork('personality');
  const personality: Personality = {
    openness: p.normal(), conscientiousness: p.normal(), extraversion: p.normal(), agreeableness: p.normal(), neuroticism: p.normal(),
  };

  const lang = LANGUAGE[code] ?? REGION_LANGUAGE[meta.region] ?? 'en';
  const mean = cohortSchooling(ds, code, sex, year);
  const plannedSchooling = sampleSchooling(mean, 0.55 * zInc + 0.35 * personality.conscientiousness + 0.75 * p.normal());

  return {
    seed: rng.seed,
    name: own.full, givenName: own.given, surname: own.surname,
    sex, birth: { year, month: birth.month, day: birth.day },
    country: code, stateName: st,
    birthplace: urban ? (r.chance(0.35) ? 'большой город' : 'город') : r.chance(0.7) ? 'деревня' : 'посёлок',
    urban, language: lang, culture,
    family,
    personality,
    constitution: p.normal(),
    plannedSchooling,
    householdPercentile: percentile,
  };
}
