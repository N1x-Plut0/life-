// Причина смерти. Сама смерть уже определена таблицей смертности (без двойного счёта);
// здесь лишь распределяем её между причинами пропорционально их интенсивности.
//   • Внешние причины — по реальным ставкам страны и года: ДТП, убийства (IHME/UNODC),
//     самоубийства (WHO), природные катастрофы и эпидемии (EM-DAT), боевые потери (UCDP),
//     материнская смертность (WHO/MMEIG). Возрастные и половые профили — оценки.
//   • Остаток — болезни: доли групп по возрасту и уровню развития — ОЦЕНКА по общим
//     закономерностям Global Burden of Disease (не страновые данные). Следующий шаг — подключить GBD.

import type { Dataset } from './dataset';
import type { Rng } from './rng';
import type { Origin, Sex } from './types';

export interface DeathCause { cause: string; group: string; origin: Origin }

function band<T>(age: number, table: [number, T][]): T {
  let v = table[0][1];
  for (const [a, t] of table) if (age >= a) v = t;
  return v;
}

const TRAFFIC_PROFILE: [number, number][] = [[0, 0.3], [5, 0.4], [15, 1.5], [30, 1.2], [60, 1.1]];
const MURDER_PROFILE: [number, number][] = [[0, 0.5], [1, 0.15], [15, 2.0], [30, 1.5], [45, 0.8], [60, 0.5]];
const SUICIDE_PROFILE: [number, number][] = [[0, 0], [10, 0.15], [15, 0.8], [25, 1.0], [45, 1.3], [65, 1.6]];

export function causeOfDeath(
  rng: Rng, ds: Dataset, code: string, sex: Sex, year: number, age: number, q: number,
  ctx: { gaveBirth?: boolean } = {},
): DeathCause {
  const mu = -Math.log(1 - Math.min(q, 0.999));
  const pop = ds.num(code, 'pop', year, 1e7);
  const y = Math.min(year, 2026);
  const m = sex === 'M';
  const ext: { cause: string; group: string; rate: number }[] = [
    { cause: 'дорожно-транспортное происшествие', group: 'внешние причины', rate: ds.num(code, 'traffic', y, 15) / 1e5 * band(age, TRAFFIC_PROFILE) * (m ? 1.5 : 0.5) },
    { cause: 'убийство', group: 'внешние причины', rate: ds.num(code, 'murder', y, 6) / 1e5 * band(age, MURDER_PROFILE) * (m ? 1.6 : 0.4) },
    { cause: 'самоубийство', group: 'внешние причины', rate: ds.num(code, m ? 'suicideM' : 'suicideF', y, m ? 14 : 5) / 1e5 * band(age, SUICIDE_PROFILE) },
    { cause: 'землетрясение', group: 'стихийное бедствие', rate: ds.num(code, 'quakeDeaths', y, 0) / pop },
    { cause: 'наводнение', group: 'стихийное бедствие', rate: ds.num(code, 'floodDeaths', y, 0) / pop },
    { cause: 'ураган или шторм', group: 'стихийное бедствие', rate: ds.num(code, 'stormDeaths', y, 0) / pop },
    { cause: 'голод во время засухи', group: 'стихийное бедствие', rate: ds.num(code, 'droughtDeaths', y, 0) / pop },
    { cause: 'цунами', group: 'стихийное бедствие', rate: ds.num(code, 'tsunamiDeaths', y, 0) / pop },
    { cause: 'эпидемия', group: 'инфекционные болезни', rate: ds.num(code, 'epidemicDeaths', y, 0) / pop },
    { cause: 'гибель в вооружённом конфликте', group: 'война', rate: ds.num(code, 'battle', y, 0) / 1e5 * (m && age >= 15 && age < 50 ? 4 : 0.3) },
  ];
  if (ctx.gaveBirth) ext.push({ cause: 'осложнения беременности и родов', group: 'материнская смертность', rate: ds.num(code, 'mmr', y, 200) / 1e5 });

  let extSum = ext.reduce((s, e) => s + e.rate, 0);
  const cap = 0.85 * mu;
  const scale = extSum > cap ? cap / extSum : 1;
  extSum *= scale;
  let r = rng.next() * mu;
  for (const e of ext) {
    r -= e.rate * scale;
    if (r < 0) return { cause: e.cause, group: e.group, origin: 'statistic' };
  }
  return { ...diseaseCause(rng, ds, code, year, age), origin: 'estimate' };
}

function diseaseCause(rng: Rng, ds: Dataset, code: string, year: number, age: number): { cause: string; group: string } {
  const gdp = ds.num(code, 'gdp', Math.min(year, 2026), 8000);
  const poor = gdp < 6000;
  const meta = ds.country(code);
  const malaria = meta.region === 'sub_saharan_africa' || (meta.region === 'south_asia' && year < 1980);
  const hiv = ds.get(code, 'hiv', Math.min(year, 2015))?.v ?? 0;
  const pick = (opts: [string, string, number][]) => {
    const i = rng.weighted(opts.map((o) => o[2]));
    return { cause: opts[i][0], group: opts[i][1] };
  };
  if (age === 0) {
    return pick([
      ['осложнения недоношенности', 'состояния новорождённых', poor ? 25 : 35],
      ['осложнения при родах', 'состояния новорождённых', poor ? 20 : 15],
      ['врождённый порок развития', 'врождённые аномалии', poor ? 8 : 25],
      ['пневмония', 'инфекционные болезни', poor ? 22 : 10],
      ['кишечная инфекция', 'инфекционные болезни', poor ? 15 : 3],
      ['сепсис', 'инфекционные болезни', 10],
    ]);
  }
  if (age < 5) {
    return pick([
      ['пневмония', 'инфекционные болезни', poor ? 30 : 15],
      ['кишечная инфекция', 'инфекционные болезни', poor ? 25 : 5],
      ['малярия', 'инфекционные болезни', malaria ? 25 : 0],
      ['корь', 'инфекционные болезни', year < 2000 ? (poor ? 12 : 4) : 2],
      ['врождённая болезнь', 'врождённые аномалии', poor ? 6 : 30],
      ['несчастный случай (утопление, падение, ожог)', 'внешние причины', poor ? 8 : 25],
      ['другая болезнь', 'прочие болезни', 10],
    ]);
  }
  if (age < 15) {
    return pick([
      ['инфекционная болезнь', 'инфекционные болезни', poor ? 35 : 10],
      ['утопление', 'внешние причины', 15],
      ['лейкоз или другой рак', 'онкология', poor ? 8 : 25],
      ['малярия', 'инфекционные болезни', malaria ? 20 : 0],
      ['несчастный случай', 'внешние причины', 20],
      ['другая болезнь', 'прочие болезни', 15],
    ]);
  }
  if (age < 50) {
    return pick([
      ['ВИЧ/СПИД', 'инфекционные болезни', hiv * 6],
      ['туберкулёз', 'инфекционные болезни', poor ? 15 : 2],
      ['другая инфекционная болезнь', 'инфекционные болезни', poor ? 12 : 3],
      ['болезнь сердца', 'сердечно-сосудистые', poor ? 15 : 22],
      ['рак', 'онкология', poor ? 12 : 30],
      ['болезнь печени', 'прочие болезни', 8],
      ['несчастный случай', 'внешние причины', 15],
      ['другая болезнь', 'прочие болезни', 12],
    ]);
  }
  if (age < 70) {
    return pick([
      ['инфаркт', 'сердечно-сосудистые', poor ? 20 : 22],
      ['инсульт', 'сердечно-сосудистые', poor ? 15 : 13],
      ['рак', 'онкология', poor ? 15 : 35],
      ['хроническая болезнь лёгких', 'органы дыхания', 8],
      ['диабет', 'эндокринные болезни', 6],
      ['инфекционная болезнь', 'инфекционные болезни', poor ? 18 : 3],
      ['болезнь печени или почек', 'прочие болезни', 8],
      ['другая болезнь', 'прочие болезни', 10],
    ]);
  }
  return pick([
    ['болезнь сердца', 'сердечно-сосудистые', 30],
    ['инсульт', 'сердечно-сосудистые', 15],
    ['рак', 'онкология', poor ? 10 : 20],
    ['пневмония', 'органы дыхания', 10],
    ['хроническая болезнь лёгких', 'органы дыхания', 7],
    ['деменция', 'нервная система', poor ? 3 : 9],
    ['диабет', 'эндокринные болезни', 5],
    ['старческая слабость', 'прочие болезни', 10],
  ]);
}
