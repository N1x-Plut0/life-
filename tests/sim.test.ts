// Проверка статистической достоверности движка (этап «Баланс и проверка статистики»).
import { describe, expect, it } from 'vitest';
import { loadAll } from '../src/node/load';
import { Life, incomeRR, constitutionRR } from '../src/sim/engine';
import { Rng } from '../src/sim/rng';
import { generateCharacter, cohortSchooling } from '../src/sim/generator';
import { POVERTY_LINE, incomeAt } from '../src/sim/economy';
import { calibrate, lifeExpectancy } from '../src/sim/mortality';
import { BIRTH_END } from '../src/sim/dataset';
import type { Sex } from '../src/sim/types';

const { ds, mort } = loadAll();
const N = 10_000;

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

describe('генератор случайности', () => {
  it('один seed — одна и та же жизнь', () => {
    const a = new Life(ds, mort, 'same-seed', {}, { autonomous: true }); a.runToEnd();
    const b = new Life(ds, mort, 'same-seed', {}, { autonomous: true }); b.runToEnd();
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
  });
  it('разные seed — разные жизни', () => {
    const names = new Set(Array.from({ length: 50 }, (_, i) => new Life(ds, mort, `s${i}`).character.name + new Life(ds, mort, `s${i}`).character.birth.year));
    expect(names.size).toBeGreaterThan(45);
  });
  it('fork даёт независимые, но воспроизводимые потоки', () => {
    const r = new Rng('x');
    expect(r.fork('a').next()).toBe(new Rng('x').fork('a').next());
    expect(r.fork('a').next()).not.toBe(r.fork('b').next());
  });
});

describe('модельные таблицы смертности', () => {
  it('калибровка попадает в целевые e0, q0, 5q0', () => {
    for (const [e0, q0, q5] of [[30, 0.2, 0.33], [45, 0.15, 0.25], [65, 0.05, 0.07], [85, 0.002, 0.003], [12, 0.3, 0.5]]) {
      const t = calibrate(e0, q0, q5);
      expect(Math.abs(t.e0 - e0)).toBeLessThan(0.05);
      expect(t.q[0]).toBeCloseTo(q0, 6);
      const l5 = [0, 1, 2, 3, 4].reduce((l, x) => l * (1 - t.q[x]), 1);
      expect(1 - l5).toBeCloseTo(q5, 4);
      expect(lifeExpectancy(t.q)).toBeCloseTo(t.e0, 6);
    }
  });
  it('таблицы для реальных стран совпадают с UN WPP e0 по полу', () => {
    for (const [c, y] of [['rus', 1995], ['jpn', 2019], ['ind', 1960], ['nga', 2000], ['khm', 1977], ['usa', 2026], ['chn', 1960]] as const) {
      for (const sex of ['F', 'M'] as Sex[]) {
        const t = mort.table(c, sex, y);
        expect(Math.abs(t.e0 - t.target.e0.v), `${c} ${sex} ${y}`).toBeLessThan(0.1);
      }
    }
  });
});

describe(`10 000 жизней против статистики`, () => {
  const cases: [string, number, Sex][] = [['jpn', 2019, 'F'], ['rus', 1995, 'M'], ['ind', 1960, 'F'], ['nga', 2000, 'M'], ['bra', 1975, 'F']];
  for (const [c, y, sex] of cases) {
    it(`${c} ${y} ${sex}: средняя продолжительность жизни = e0 периода (UN WPP)`, () => {
      const ages: number[] = [];
      let under5 = 0;
      for (let i = 0; i < N; i++) {
        const life = new Life(ds, mort, `p-${c}-${i}`, { country: c, year: y, sex }, { mortalityOnly: true, neutralMortality: true, periodYear: y });
        life.runToEnd();
        ages.push(life.state.death!.ageExact);
        if (life.state.death!.age < 5) under5++;
      }
      const e0 = ds.num(c, sex === 'F' ? 'lexF' : 'lexM', y, 0);
      const sd = Math.sqrt(mean(ages.map((a) => (a - mean(ages)) ** 2)));
      expect(Math.abs(mean(ages) - e0), `симуляция ${mean(ages).toFixed(2)} vs UN WPP ${e0}`).toBeLessThan(3.5 * sd / Math.sqrt(N));
      const q5 = mort.table(c, sex, y).target.q5;
      expect(Math.abs(under5 / N - q5)).toBeLessThan(4 * Math.sqrt(q5 * (1 - q5) / N) + 0.001);
    });
  }

  it('индивидуальные модификаторы риска не смещают среднюю продолжительность жизни когорты', () => {
    const c = 'mex', y = 1980, sex: Sex = 'M';
    const ages: number[] = [];
    for (let i = 0; i < N; i++) {
      const life = new Life(ds, mort, `rr-${i}`, { country: c, year: y, sex }, { mortalityOnly: true });
      life.runToEnd(); ages.push(life.state.death!.ageExact);
    }
    const cohort = mort.cohortE0(c, sex, y);
    // неоднородность риска чуть повышает среднюю (эффект отбора) — допускаем ±1.5 года
    expect(Math.abs(mean(ages) - cohort), `${mean(ages).toFixed(2)} vs ${cohort.toFixed(2)}`).toBeLessThan(1.5);
    // нормировка множителей: среднее ≈ 1
    const r = new Rng('rr');
    expect(mean(Array.from({ length: 20000 }, () => incomeRR(r.next())))).toBeCloseTo(1, 2);
    expect(mean(Array.from({ length: 20000 }, () => constitutionRR(r.normal())))).toBeCloseTo(1, 1);
  });
});

describe('генерация персонажа', () => {
  it('страна рождения выбирается пропорционально числу рождений', () => {
    const y = 2000, n = 20000; const counts: Record<string, number> = {};
    const r = new Rng('births');
    for (let i = 0; i < n; i++) { const b = ds.sampleBirth(r, { year: y }); counts[b.country] = (counts[b.country] ?? 0) + 1; }
    for (const c of ['ind', 'chn', 'nga', 'usa', 'isl']) {
      const p = ds.births(c, y).v / ds.worldBirths(y);
      expect(Math.abs((counts[c] ?? 0) / n - p), c).toBeLessThan(4 * Math.sqrt(p * (1 - p) / n) + 0.0005);
    }
  });
  it('даты рождения не выходят за 1950-01-01 … 2026-12-05', () => {
    const r = new Rng('dates');
    for (let i = 0; i < 5000; i++) {
      const b = ds.sampleBirth(r, { year: r.chance(0.5) ? 2026 : undefined });
      expect(b.year).toBeGreaterThanOrEqual(1950);
      if (b.year === 2026) expect(b.month * 100 + b.day).toBeLessThanOrEqual(BIRTH_END.month * 100 + BIRTH_END.day);
    }
  });
  it('соотношение полов, образование и бедность соответствуют статистике', () => {
    const c = 'ind', y = 1990, n = 5000;
    let males = 0; const school: number[] = []; let poor = 0;
    for (let i = 0; i < n; i++) {
      const ch = generateCharacter(ds, mort, new Rng(`g-${i}`), { country: c, year: y });
      if (ch.sex === 'M') males++;
      if (ch.sex === 'F') school.push(ch.plannedSchooling);
      if (incomeAt(ds, c, y, ch.householdPercentile) < POVERTY_LINE) poor++;
    }
    expect(males / (n - males)).toBeGreaterThan(1.0);
    expect(males / (n - males)).toBeLessThan(1.2);
    expect(Math.abs(mean(school) - cohortSchooling(ds, c, 'F', y))).toBeLessThan(0.45);
    expect(Math.abs(poor / n - ds.num(c, 'epov', y, 0) / 100)).toBeLessThan(0.025);
  });
});

describe('исторические события', () => {
  it('события привязаны к стране: распад СССР не случается в США', () => {
    for (let i = 0; i < 30; i++) {
      const l = new Life(ds, mort, `h-${i}`, { country: 'usa', year: 1975 }, { autonomous: true }); l.runToEnd();
      expect(l.state.events.some((e) => e.ref === 'ussr-collapse')).toBe(false);
    }
    let seen = 0;
    for (let i = 0; i < 30; i++) {
      const l = new Life(ds, mort, `h2-${i}`, { country: 'rus', year: 1975 }, { autonomous: true }); l.runToEnd();
      if (l.state.events.some((e) => e.ref === 'ussr-collapse')) seen++;
    }
    expect(seen).toBeGreaterThan(20); // все, кто дожил до 16 лет
  });
  it('СССР в названии государства при рождении в 1970 году', () => {
    const l = new Life(ds, mort, 'ussr', { country: 'ukr', year: 1970 });
    expect(l.character.stateName).toContain('СССР');
  });
});

describe('развилки и разговоры', () => {
  it('каждый разговор и выбор отрабатывает без ошибок и детерминирован', async () => {
    const { ds, mort } = loadAll();
    const { spots, npcsAt, topics, talk, canTalk } = await import('../src/sim/npc');
    const run = (seed: string) => {
      const L = new Life(ds, mort, seed, {}, { autonomous: false });
      let k = 0;
      while (L.state.alive && k++ < 120) {
        for (const d of [...L.state.pending]) L.choose(d.id, d.options[k % d.options.length].id);
        for (const sp of spots(L)) for (const n of npcsAt(L, sp)) {
          const ts = topics(L, n);
          if (ts.length && canTalk(L, n)) talk(L, n, ts[k % ts.length].id);
        }
        L.step();
      }
      return L.state.events.map((e) => e.text).join('|');
    };
    for (let i = 0; i < 40; i++) expect(run('t' + i)).toBe(run('t' + i));
  });
});
