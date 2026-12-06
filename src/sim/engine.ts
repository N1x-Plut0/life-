// Движок жизни: центральные часы (1 шаг = 1 год), планировщик событий, развитие персонажа.
// Каждая подсистема получает свой поток случайности (rng.fork), поэтому жизнь полностью
// воспроизводима по seed и не «съезжает» при добавлении новых событий.

import type { Dataset } from './dataset';
import { Mortality, A0 } from './mortality';
import { Rng } from './rng';
import type { Character, Decision, EventCategory, LifeEvent, LifeState, Origin, Partner, Sex } from './types';
import { generateCharacter, occupationFor, stateName, countryNameRu, type GenerateOptions } from './generator';
import { causeOfDeath } from './causes';
import { agricultureShare, incomeAt, incomeLabel, POVERTY_LINE } from './economy';
import { clamp, normCdf, normInv } from './math';
import { HISTORY, type HistoryEvent } from '../data/history';
import { NAMES } from '../data/names';
import { DILEMMAS, dilemmaById, lifestyleRR } from './dilemmas';

export interface EngineOptions {
  /** Без индивидуальных модификаторов смертности — для проверки калибровки по таблицам. */
  neutralMortality?: boolean;
  /** Не генерировать события, только возраст и смертность (быстро, для статистических тестов). */
  mortalityOnly?: boolean;
  /** Заморозить смертность на таблице одного календарного года (проверка против периодной e0). */
  periodYear?: number;
  /** Автономный режим: решения принимаются автоматически по характеру персонажа. */
  autonomous?: boolean;
}

export const TODAY = { year: 2026, month: 12, day: 5 };

/** Грамматический род: g(sex, 'пошёл', 'пошла'). */
export const g = (sex: Sex, m: string, f: string) => (sex === 'M' ? m : f);

/** Относительный риск смертности по доходу: Q1/Q5 ≈ 2 (оценка по Chetty et al. 2016, Mackenbach 2008). Нормирован к среднему 1. */
export const incomeRR = (p: number) => Math.exp(-0.7 * (p - 0.5)) / 1.0204;
/** Конституция здоровья (z) → RR, логнормально с E = 1. */
export const constitutionRR = (z: number) => Math.exp(0.3 * z - 0.045);

function laborParticipation(region: string, sex: Sex, year: number, code: string): number {
  if (sex === 'M') return 0.9;
  const exSocialist = ['rus', 'ukr', 'blr', 'kaz', 'uzb', 'pol', 'cze', 'svk', 'hun', 'rou', 'bgr', 'chn', 'vnm', 'est', 'lva', 'ltu', 'cub', 'prk'];
  if (exSocialist.includes(code)) return 0.78;
  const t = clamp((year - 1950) / 70, 0, 1);
  const tab: Record<string, [number, number]> = {
    middle_east_north_africa: [0.12, 0.2], south_asia: [0.25, 0.25], europe_central_asia: [0.35, 0.72],
    america: [0.3, 0.6], east_asia_pacific: [0.45, 0.6], sub_saharan_africa: [0.6, 0.62],
  };
  const [a, b] = tab[region] ?? [0.4, 0.55];
  return a + (b - a) * t; // оценка по ILOSTAT (участие женщин в рабочей силе)
}

/** Частное предпринимательство фактически запрещено (плановая экономика). Исторический факт, грубая граница по годам. */
const PLANNED: [string[], number][] = [
  [['rus', 'ukr', 'blr', 'mda', 'est', 'lva', 'ltu', 'geo', 'arm', 'aze', 'kaz', 'uzb', 'tkm', 'kgz', 'tjk'], 1987],
  [['cze', 'svk', 'rou', 'bgr', 'alb', 'mng'], 1989], [['chn'], 1978], [['vnm', 'lao'], 1986], [['khm'], 1989], [['cub', 'prk'], 2100],
];
export function privateBusinessAllowed(code: string, year: number): boolean {
  return !PLANNED.some(([codes, until]) => codes.includes(code) && year <= until);
}

function divorceHazard(region: string, year: number): number {
  const t = clamp((year - 1955) / 35, 0, 1);
  const tab: Record<string, [number, number]> = {
    europe_central_asia: [0.003, 0.012], america: [0.004, 0.013], east_asia_pacific: [0.001, 0.006],
    middle_east_north_africa: [0.004, 0.006], south_asia: [0.0005, 0.0015], sub_saharan_africa: [0.006, 0.008],
  };
  const [a, b] = tab[region] ?? [0.003, 0.008];
  return a + (b - a) * t; // оценка (грубые коэффициенты разводов, UN Demographic Yearbook)
}

function retirementAge(code: string, sex: Sex): number {
  if (['rus', 'ukr', 'blr', 'kaz', 'chn', 'uzb', 'kgz', 'tjk', 'tkm', 'aze', 'arm', 'geo', 'mda'].includes(code)) return sex === 'F' ? 55 : 60;
  return sex === 'F' ? 62 : 64;
}

export class Life {
  readonly ds: Dataset;
  readonly mort: Mortality;
  readonly rng: Rng;
  readonly opts: EngineOptions;
  readonly state: LifeState;
  private personalTarget = 0; // желаемое число детей
  private adultZ = 0;         // экономическое положение взрослого (z-оценка)
  private shocks: { until: number; factor: number }[] = [];

  constructor(ds: Dataset, mort: Mortality, seed: string, gen: GenerateOptions = {}, opts: EngineOptions = {}) {
    this.ds = ds; this.mort = mort; this.rng = new Rng(seed); this.opts = opts;
    const c = generateCharacter(ds, mort, this.rng, gen);
    const place = { year: c.birth.year, country: c.country, place: c.birthplace, urban: c.urban, stateName: c.stateName };
    this.state = {
      character: c, year: c.birth.year, age: 0, alive: true,
      stats: {
        health: 0.85, energy: 0.9, mobility: 0.1, happiness: 0.6, stress: 0.1, confidence: 0.5, motivation: 0.6,
        family: c.family.relationship, friends: 0.1, romance: 0, community: 0.3, skills: 0, experience: 0,
      },
      economy: {
        percentile: c.householdPercentile, incomePerDay: incomeAt(ds, c.country, c.birth.year, c.householdPercentile),
        savings: 0, debt: 0, housing: 'parents', employment: 'child',
      },
      educationYears: 0, inSchool: false, degree: 'none',
      places: [place], current: place, partners: [], children: [], events: [], flags: {}, pending: [], decisions: [],
    };
    this.adultZ = normInv(c.householdPercentile);
    if (!opts.mortalityOnly) this.birthEvents();
  }

  get character(): Character { return this.state.character; }
  get sex(): Sex { return this.state.character.sex; }

  // ——— помощники для развилок и разговоров ———
  /** Сдвиг экономического положения взрослого (z-оценка); в детстве — сдвиг перцентиля семьи. */
  shiftEconomy(dz: number) {
    if (this.state.age < 18) this.state.economy.percentile = clamp(this.state.economy.percentile + dz * 0.15, 0.005, 0.995);
    else { this.adultZ += dz; this.state.economy.percentile = clamp(normCdf(this.adultZ), 0.005, 0.995); }
  }
  shock(factor: number, years = 0) { this.shocks.push({ until: this.state.year + years, factor }); }
  wantMoreChildren(d: number) { this.personalTarget = Math.max(0, this.personalTarget + d); this.state.flags.childTarget = this.personalTarget; }
  /** Сменить или найти работу по правилам рынка труда страны. */
  findJob(r: Rng, verbFound = true): boolean {
    const st = this.state; const code = st.current.country;
    const unemp = this.ds.num(code, 'unemp', Math.min(st.year, 2026), 6) / 100;
    if (!r.chance(1 - unemp * 1.5)) return false;
    const agri = agricultureShare(this.ds.num(code, 'gdp', Math.min(st.year, 2100), 5000));
    st.economy.occupation = occupationFor(r, { educationYears: st.educationYears, urban: st.current.urban, agriShare: agri, sex: this.sex, year: st.year });
    st.economy.employment = 'employed'; st.flags.inLabor = true; st.flags.hadJob = true; st.flags.searching = false;
    if (verbFound) this.log('career', `${g(this.sex, 'Нашёл', 'Нашла')} работу: ${st.economy.occupation}.`, 'statistic', 1);
    return true;
  }
  startStudy(extraYears: number) {
    const st = this.state;
    this.character.plannedSchooling = st.educationYears + extraYears;
    st.inSchool = true; st.economy.employment = 'student';
  }
  partner() { return this.state.partners.find((p) => !p.endedYear); }
  /** Сколько «свободного времени» осталось в этом году (на прогулки и разговоры). */
  actionsLeft = 3;
  talkedThisYear = new Set<string>();
  fork(label: string): Rng { return this.r(label); }
  /** Имена, которые уже заняты близкими (чтобы не было двух сестёр Хадиджа или жены с именем сестры). */
  usedNames(): Set<string> {
    const st = this.state; const f = this.character.family;
    return new Set([this.character.givenName, ...f.siblings.map((x) => x.name), ...st.partners.map((x) => x.name), ...st.children.map((x) => x.name)]);
  }
  freshName(r: Rng, pool: readonly string[]): string {
    const used = this.usedNames(); const free = pool.filter((n) => !used.has(n));
    return r.pick(free.length ? free : pool);
  }

  // ——— журнал ———
  log(category: EventCategory, text: string, origin: Origin, weight: 0 | 1 | 2 | 3 = 1, ref?: string) {
    const e: LifeEvent = { year: this.state.year, age: this.state.age, category, text, origin, weight, ref };
    this.state.events.push(e);
    return e;
  }

  bump(k: keyof LifeState['stats'], d: number) { this.state.stats[k] = clamp(this.state.stats[k] + d, 0, 1); }

  private birthEvents() {
    const c = this.character; const s = this.sex; const f = c.family;
    const country = countryNameRu(this.ds, c.country);
    const place = c.stateName === country ? country : `${c.stateName} (сегодня — ${country})`;
    this.log('birth', `${g(s, 'Родился', 'Родилась')} ${c.birth.day}.${String(c.birth.month).padStart(2, '0')}.${c.birth.year}: ${c.birthplace}, ${place}.`, 'statistic', 3);
    const hh: Record<string, string> = {
      two_parents: 'в семье с обоими родителями', extended: 'в большой семье вместе с бабушками и дедушками',
      single_mother: 'в семье матери-одиночки', single_father: 'в семье отца-одиночки',
    };
    const sibs = f.siblings.filter((x) => x.alive).length;
    const lost = f.siblings.length - sibs;
    const ma = c.birth.year - f.mother.birthYear, fa = c.birth.year - f.father.birthYear;
    let text = `Растёт ${hh[f.household] ?? 'в семье'}. Маме ${ma} ${plural(ma, 'год', 'года', 'лет')} (${f.mother.occupation})`;
    if (f.father.present) text += `, папе ${fa} (${f.father.occupation})`;
    text += `. ${f.birthOrder === 1 ? 'Первый ребёнок' : `${f.birthOrder}-й ребёнок`} в семье`;
    if (sibs) text += `, старших братьев и сестёр: ${sibs}`;
    text += '.';
    if (lost) text += ` ${lost === 1 ? 'Один старший ребёнок' : `${lost} старших детей`} в семье ${lost === 1 ? 'умер' : 'умерли'} до рождения ${c.givenName}.`;
    this.log('family', text, 'estimate', 2);
    const e = this.state.economy;
    this.log('economy', `Доход семьи — около ${fmtMoney(e.incomePerDay)} в день на человека (${incomeLabel(e.incomePerDay)}, ${Math.round(e.percentile * 100)}-й перцентиль в стране).`, 'statistic', 1);
  }

  // ——— основной цикл ———

  /** Прожить один год. Возвращает новые события года. */
  step(): LifeEvent[] {
    const st = this.state;
    if (!st.alive) return [];
    if (st.pending.length) {
      if (this.opts.autonomous || this.opts.mortalityOnly) for (const d of [...st.pending]) this.choose(d.id, d.auto);
      else throw new Error('Есть нерешённые решения: вызовите choose()');
    }
    const before = st.events.length;
    if (!this.opts.mortalityOnly) {
      if (st.age > 0) this.ageStats();
      this.history();
      this.family();
      this.education();
      this.career();
      this.social();
      this.environment();
      this.technology();
      this.dilemmas();
      this.ordinaryYear(before);
    }
    this.mortality();
    if (st.alive) { st.age++; st.year++; }
    this.actionsLeft = st.age < 4 ? 1 : 3; this.talkedThisYear.clear();
    return st.events.slice(before);
  }

  /** Прожить до конца (автономно). */
  runToEnd(maxYears = 130): LifeState {
    for (let i = 0; i < maxYears && this.state.alive; i++) {
      if (this.state.pending.length) for (const d of [...this.state.pending]) this.choose(d.id, d.auto);
      this.step();
    }
    return this.state;
  }

  /** Перемотка до следующего важного события (вес ≥ 2) или решения. */
  nextImportant(): LifeEvent[] {
    const out: LifeEvent[] = [];
    while (this.state.alive) {
      if (this.state.pending.length && !this.opts.autonomous) break;
      const ev = this.step();
      out.push(...ev);
      if (ev.some((e) => e.weight >= 2)) break;
    }
    return out;
  }

  choose(decisionId: string, optionId: string) {
    const st = this.state;
    const d = st.pending.find((x) => x.id === decisionId);
    if (!d) return;
    const opt = d.options.find((o) => o.id === optionId) ?? d.options[0];
    st.pending = st.pending.filter((x) => x !== d);
    st.decisions.push({ id: d.id, year: d.year, choice: opt.id, label: opt.label });
    const from = st.events.length;
    this.log('decision', `${d.prompt} — ${opt.label}.`, 'fiction', 1);
    this.applyDecision(d.id, opt.id);
    // последствия выбора относятся к тому году, когда выбор встал
    for (const e of st.events.slice(from)) { e.year = d.year; e.age = d.age; }
  }

  private ask(d: Omit<Decision, 'year' | 'age'>) {
    this.state.pending.push({ ...d, year: this.state.year, age: this.state.age });
  }

  private r(system: string): Rng { return this.rng.fork(`${system}:${this.state.age}`); }

  // ——— подсистемы ———

  private ageStats() {
    const st = this.state; const a = st.age; const c = this.character;
    // Здоровье: плавная возрастная кривая + конституция (вымышленная шкала для интерфейса).
    const base = a < 30 ? 0.9 : 0.9 - Math.pow((a - 30) / 70, 1.6) * 0.75;
    st.stats.health = clamp(st.stats.health * 0.7 + (base + 0.05 * c.constitution) * 0.3, 0.02, 1);
    st.stats.energy = clamp(a < 20 ? 0.95 : 1 - (a - 20) / 90, 0.1, 1);
    st.stats.mobility = clamp(a < 3 ? a / 3 : a < 70 ? 1 : 1 - (a - 70) / 40, 0.05, 1);
    st.stats.stress = clamp(st.stats.stress * 0.7 + 0.05 + 0.04 * c.personality.neuroticism, 0, 1);
    const target = 0.6 + 0.06 * c.personality.extraversion - 0.07 * c.personality.neuroticism - 0.3 * st.stats.stress + 0.1 * (st.stats.family - 0.5);
    st.stats.happiness = clamp(st.stats.happiness * 0.6 + target * 0.4, 0, 1);
    if (st.economy.employment === 'employed' || st.economy.employment === 'self_employed') st.stats.experience = clamp(st.stats.experience + 0.03, 0, 1);
    // экономика: доход на текущий год
    const e = st.economy;
    const shock = this.shocks.filter((s) => s.until >= st.year).reduce((m, s) => m * s.factor, 1);
    e.incomePerDay = incomeAt(this.ds, st.current.country, Math.min(st.year, 2100), e.percentile) * shock;
  }

  private history() {
    const st = this.state; const r = this.r('history');
    for (const h of HISTORY) {
      if (st.year < h.start || st.year > h.end) continue;
      if (h.countries !== '*' && !h.countries.includes(st.current.country)) continue;
      const minAge = h.minAge ?? 6;
      const first = st.year === h.start || (st.age === 0 && h.scope === 'direct');
      if (first && st.age >= minAge) {
        const span = h.end > h.start ? ` (${h.start}–${h.end})` : '';
        this.log('history', `${h.name}${span}.${h.consequences ? ' ' + h.consequences : ''}`, 'history', h.scope === 'direct' ? 2 : 0, h.id);
      }
      if (h.scope === 'direct' && h.exposure && st.age >= (h.minAge ?? 6) && !st.flags[`hx:${h.id}`] && r.chance(h.exposure)) {
        st.flags[`hx:${h.id}`] = st.year;
        this.applyHistory(h, r);
      }
    }
  }

  private applyHistory(h: HistoryEvent, r: Rng) {
    const st = this.state; const s = this.sex; const fx = h.effects ?? {};
    const texts: Record<string, string> = {
      war: st.age < 14 ? `Детство ${this.character.givenName} пришлось на войну: страх, нехватка еды, разлука с близкими.` : `Война напрямую коснулась ${g(s, 'его', 'её')} жизни: ${r.pick(['разрушенный дом', 'гибель знакомых', 'вынужденный переезд', 'потеря работы', 'жизнь под обстрелами'])}.`,
      famine: 'Голод: семья неделями жила впроголодь.',
      economy: `Кризис ударил по семье: ${r.pick(['зарплату задерживали месяцами', 'сбережения обесценились', 'пришлось искать вторую работу', 'семья сократила расходы на всё'])}.`,
      politics: `Политические события изменили ${g(s, 'его', 'её')} жизнь: ${r.pick(['близкие попали под преследования', 'пришлось менять планы', 'жизнь стала тревожнее'])}.`,
      health: h.id === 'covid' ? r.pick(['Карантин и удалённый режим на месяцы изменили привычную жизнь.', `${g(s, 'Переболел', 'Переболела')} COVID-19 и долго ${g(s, 'восстанавливался', 'восстанавливалась')}.`, 'Пандемия ударила по доходам семьи.']) : 'Эпидемия коснулась семьи.',
      disaster: `${h.name} напрямую затронула семью.`,
    };
    const text = texts[h.category] ?? `${h.name} напрямую ${g(s, 'повлияло на его жизнь', 'повлияло на её жизнь')}.`;
    this.log('history', text, 'fiction', 2, h.id);
    if (fx.stress) this.bump('stress', fx.stress);
    if (fx.happiness) this.bump('happiness', fx.happiness);
    if (fx.health) this.bump('health', fx.health);
    if (fx.income) this.shocks.push({ until: st.year + 2, factor: 1 + fx.income });
    if (fx.migrateChance && r.chance(fx.migrateChance * 5)) this.flee(r, h);
  }

  private flee(r: Rng, h: HistoryEvent) {
    const st = this.state;
    const neighbors = this.ds.allCountries().filter((c) => c.code !== st.current.country && c.region === this.ds.country(st.current.country).region && this.ds.hasCountry(c.code));
    if (!neighbors.length || r.chance(0.6)) {
      this.move(st.current.country, r.chance(0.5), 'вынужденный переезд внутри страны', 'history');
      return;
    }
    const dest = r.pick(neighbors);
    this.move(dest.code, true, `бегство от событий «${h.name}»`, 'history');
  }

  move(country: string, urban: boolean, reason: string, origin: Origin) {
    const st = this.state;
    const changedCountry = country !== st.current.country;
    const name = countryNameRu(this.ds, country);
    const place = { year: st.year, country, place: urban ? 'город' : 'деревня', urban, stateName: stateName(country, st.year, name) };
    st.places.push(place); st.current = place;
    this.log('migration', changedCountry ? `Переезд в другую страну — ${place.stateName} (${reason}).` : `Переезд: ${urban ? 'в город' : 'в сельскую местность'} (${reason}).`, origin, changedCountry ? 3 : 2);
    this.bump('stress', 0.1); this.bump('friends', -0.15);
  }

  private family() {
    const st = this.state; const f = this.character.family; const r = this.r('family'); const s = this.sex;
    const code = this.character.country;
    // рождение братьев и сестёр
    for (const by of f.plannedSiblings) {
      if (by === st.year && f.mother.alive) {
        const ss: Sex = r.chance(0.512) ? 'M' : 'F';
        const nm = this.freshName(r, (NAMES[this.character.culture] ?? NAMES.anglo)[ss === 'M' ? 'male' : 'female']);
        f.siblings.push({ name: nm, sex: ss, birthYear: by, alive: true, rr: 1 });
        if (st.age >= 2) this.log('family', `Родил${ss === 'M' ? 'ся брат' : 'ась сестра'} — ${nm}.`, 'estimate', 1);
        st.economy.percentile = clamp(st.economy.percentile - 0.01, 0.005, 0.995);
      }
    }
    // смерть родителей — по таблицам смертности страны (без модификаторов)
    for (const p of [f.mother, f.father]) {
      if (!p.alive) continue;
      const age = st.year - p.birthYear;
      if (r.chance(this.mort.q(code, p.sex, Math.min(st.year, 2100), age))) {
        p.alive = false; p.deathYear = st.year;
        const who = p.role === 'mother' ? 'мать' : 'отец';
        this.log('family', `Умер${p.role === 'mother' ? 'ла' : ''} ${who} в возрасте ${age} ${plural(age, 'года', 'лет', 'лет')}.`, 'statistic', st.age < 18 ? 3 : 2);
        this.bump('happiness', st.age < 18 ? -0.25 : -0.15); this.bump('stress', 0.2);
        if (st.age < 18) {
          st.economy.percentile = clamp(st.economy.percentile - 0.08, 0.005, 0.995);
          if (!f.mother.alive && !f.father.alive) {
            f.household = f.extendedHousehold || r.chance(0.7) ? 'grandparents' : r.chance(0.5) ? 'adopted' : 'institution';
            const txt = { grandparents: 'Осиротевшего ребёнка забрали к себе бабушка и дедушка или другие родственники.', adopted: `${g(s, 'Его', 'Её')} усыновила другая семья.`, institution: `${g(s, 'Он попал', 'Она попала')} в детский дом.` }[f.household as 'grandparents'];
            this.log('family', txt, 'estimate', 3);
          }
        }
      }
    }
    // братья и сёстры тоже смертны
    for (const sb of f.siblings) {
      if (!sb.alive || sb.birthYear >= st.year) continue;
      if (r.chance(this.mort.q(code, sb.sex, Math.min(st.year, 2100), st.year - sb.birthYear))) {
        sb.alive = false; sb.deathYear = st.year;
        this.log('family', `Умер${sb.sex === 'F' ? 'ла' : ''} ${sb.sex === 'F' ? 'сестра' : 'брат'} ${sb.name} (${st.year - sb.birthYear} лет).`, 'statistic', 2);
        this.bump('happiness', -0.12);
      }
    }
    // развод родителей (оценка)
    if (st.age < 18 && (f.household === 'two_parents' || f.household === 'extended')) {
      if (f.mother.alive && f.father.alive && r.chance(divorceHazard(this.ds.country(code).region, st.year))) {
        f.household = 'single_mother'; f.father.present = false;
        this.log('family', 'Родители развелись. Дальше росла с мамой.'.replace('росла', g(s, 'рос', 'росла')), 'estimate', 2);
        this.bump('stress', 0.15); this.bump('family', -0.1);
        st.economy.percentile = clamp(st.economy.percentile - 0.06, 0.005, 0.995);
      }
    }
    // финансовые колебания семьи в детстве
    if (st.age < 18 && st.age > 0 && r.chance(0.07)) {
      const up = r.chance(0.5);
      st.economy.percentile = clamp(st.economy.percentile + (up ? 0.07 : -0.07), 0.005, 0.995);
      const biz = privateBusinessAllowed(code, st.year);
      const good = f.father.present ? ['отец получил повышение', 'мама нашла работу получше', biz ? 'родители открыли небольшое дело' : 'семья получила квартиру', 'помогли родственники'] : ['мама нашла работу получше', 'мама получила повышение', 'помогли родственники'];
      this.log('family', up ? `Дела семьи пошли в гору: ${r.pick(good)}.` : `Тяжёлый год для семьи: ${r.pick(['кто-то из родителей потерял работу', 'неурожай', 'долги', 'болезнь в семье'])}.`, 'fiction', 1);
    }
    // урбанизация: переезд семьи из деревни в город — темп по реальному росту доли горожан
    if (!st.current.urban && st.age < 18) {
      const u0 = this.ds.num(code, 'urban', st.year, 40), u1 = this.ds.num(code, 'urban', st.year + 1, 40);
      const p = clamp((u1 - u0) / Math.max(5, 100 - u0), 0, 0.2);
      if (r.chance(p)) this.move(st.current.country, true, 'семья переехала в поисках работы', 'statistic');
    }
  }

  private education() {
    const st = this.state; const c = this.character; const r = this.r('edu'); const s = this.sex;
    const planned = c.plannedSchooling;
    if (st.age === 6 || (st.age === 7 && !st.inSchool && st.educationYears === 0)) {
      if (planned > 0 && !st.inSchool && st.educationYears === 0) {
        st.inSchool = true; st.economy.employment = 'student';
        this.log('education', `${g(s, 'Пошёл', 'Пошла')} в школу.`, 'statistic', 2);
      } else if (planned === 0 && st.age === 7) {
        this.log('education', `В школу ${g(s, 'он так и не пошёл', 'она так и не пошла')}: ${st.current.urban ? 'семье нужны были рабочие руки' : 'школы рядом не было, а в хозяйстве нужна была помощь'}.`, 'statistic', 2);
        st.flags.illiterate = true;
      }
    }
    if (!st.inSchool) {
      if (st.age >= 9 && st.age <= 14 && st.educationYears < 6 && !st.flags.childLabor && r.chance(0.3)) {
        st.flags.childLabor = true;
        this.log('career', st.current.urban ? 'Начал(а) подрабатывать, чтобы помогать семье.'.replace('(а)', s === 'F' ? 'а' : '') : 'Работает в поле и по хозяйству наравне со взрослыми.', 'estimate', 1);
      }
      return;
    }
    st.educationYears++;
    const y = st.educationYears;
    if (y === 6) { st.degree = 'primary'; }
    if (r.chance(0.06)) this.log('education', c.personality.conscientiousness + r.normal(0, 1) > 0.5 ? r.pick(['Отличные оценки весь год.', 'Победа на школьной олимпиаде.', 'Учитель отметил способности к математике.', 'Увлечение книгами — читает всё подряд.']) : r.pick(['Трудный год в школе: плохие оценки.', 'Остался(ась) на второй год.'.replace('(ась)', s === 'F' ? 'ась' : '').replace('Остался', s === 'F' ? 'Осталась' : 'Остался'), 'Конфликт с учителем.', 'Перевод в другую школу.']), 'fiction', 0);
    if (y >= planned) {
      // выход из системы образования
      if (y >= 11 && y < 14 && planned < 14) {
        this.ask({ id: 'higher_ed', prompt: 'Школа позади. Что дальше?', options: [
          { id: 'study', label: 'Попробовать поступить в вуз', hint: 'Шанс поступления зависит от успеваемости и дохода семьи' },
          { id: 'work', label: 'Пойти работать' },
        ], auto: c.personality.openness + c.personality.conscientiousness > 1.2 ? 'study' : 'work' });
      }
      this.finishSchool(y);
    } else if (y === 11 && planned >= 14) {
      this.log('education', `Окончил${g(s, '', 'а')} школу и ${g(s, 'поступил', 'поступила')} в ${planned >= 16 ? 'университет' : 'колледж/институт'}.`, 'statistic', 2);
      st.degree = 'secondary';
      if (r.chance(0.12 + 0.05 * c.personality.conscientiousness)) this.log('education', 'Получает стипендию за успехи в учёбе.', 'fiction', 1);
      if (!st.current.urban && r.chance(0.7)) this.move(st.current.country, true, 'учёба', 'statistic');
    }
  }

  private finishSchool(y: number) {
    const st = this.state; const s = this.sex;
    st.inSchool = false;
    st.degree = y >= 18 ? 'postgraduate' : y >= 15 ? 'tertiary' : y >= 11 ? 'secondary' : y >= 6 ? 'primary' : 'none';
    const label = y >= 9 && y < 11 ? 'неполную среднюю школу' : { postgraduate: 'аспирантуру/магистратуру', tertiary: 'высшее учебное заведение', secondary: 'среднюю школу', primary: 'начальную школу', none: 'несколько классов школы' }[st.degree];
    this.log('education', `${g(s, 'Окончил', 'Окончила')} ${label} (${y} лет учёбы).`, 'statistic', 2);
    st.economy.employment = st.age >= 15 ? 'not_working' : 'child';
    // экономическое положение взрослого: семья + образование + случай
    const eduZ = (y - cohortMean(this)) / 3.5;
    const r = this.r('adult');
    this.adultZ = 0.45 * normInv(this.character.householdPercentile) + 0.45 * eduZ + 0.6 * r.normal();
  }

  private dilemmas() {
    const st = this.state;
    if (this.opts.mortalityOnly || st.pending.length) return;
    const r = this.r('dilemma');
    const ok = DILEMMAS.filter((d) => {
      const last = st.flags[`dl:${d.id}`];
      if (last !== undefined && (d.once || st.year - Number(last) < (d.cooldown ?? 8))) return false;
      return d.when(this, st);
    });
    // одна развилка за год; вероятность каждой — своя
    for (const d of r.shuffle(ok)) {
      const p = typeof d.chance === 'function' ? d.chance(this, st) : d.chance;
      if (!r.chance(p)) continue;
      st.flags[`dl:${d.id}`] = st.year;
      const opts = d.options(this, st);
      this.ask({ id: `dl:${d.id}`, prompt: d.prompt(this, st), options: opts.map(({ id, label, hint }) => ({ id, label, hint })), auto: d.auto(this, st) });
      return;
    }
  }

  private applyDecision(id: string, choice: string) {
    const st = this.state; const r = this.r('decision'); const c = this.character; const s = this.sex;
    if (id.startsWith('dl:')) { dilemmaById(id.slice(3))?.resolve(this, st, choice, this.r(id)); return; }
    if (id === 'higher_ed') {
      if (choice === 'study') {
        const p = clamp(0.25 + 0.15 * c.personality.conscientiousness + 0.2 * (this.character.householdPercentile - 0.5), 0.05, 0.8);
        if (r.chance(p)) {
          c.plannedSchooling = st.educationYears + 4 + (r.chance(0.3) ? 2 : 0);
          st.inSchool = true; st.economy.employment = 'student';
          this.log('education', `${g(s, 'Поступил', 'Поступила')} в вуз!`, 'fiction', 2);
          if (!st.current.urban && r.chance(0.7)) this.move(st.current.country, true, 'учёба', 'statistic');
        } else this.log('education', `Поступить не удалось — ${g(s, 'пошёл', 'пошла')} работать.`, 'fiction', 1);
      }
    } else if (id === 'move_city' && choice === 'move') {
      this.move(st.current.country, true, 'в поисках работы и возможностей', 'statistic');
      this.adultZ += 0.3;
    } else if (id === 'children' ) {
      this.personalTarget = choice === 'more' ? this.personalTarget + 1 : choice === 'stop' ? st.children.length : this.personalTarget;
    }
  }

  private career() {
    const st = this.state; const c = this.character; const r = this.r('career'); const s = this.sex; const e = st.economy;
    const code = st.current.country;
    if (st.age < 15 || st.inSchool) return;
    const region = this.ds.country(code).region;
    const unemp = this.ds.num(code, 'unemp', Math.min(st.year, 2026), 6) / 100;
    // пенсия
    const ret = retirementAge(code, s);
    if (st.age >= ret && (e.employment === 'employed') && r.chance(st.current.urban ? 0.6 : 0.25)) {
      e.employment = 'retired';
      this.log('career', `${g(s, 'Вышел', 'Вышла')} на пенсию.`, 'estimate', 2);
      this.adultZ -= 0.3;
    }
    if (e.employment === 'retired') { this.updatePercentile(); return; }
    if (st.age >= 75) { if (e.employment !== 'not_working') { e.employment = 'not_working'; } this.updatePercentile(); return; }

    if (st.flags.inLabor === undefined) st.flags.inLabor = r.chance(laborParticipation(region, s, st.year, code));
    if (e.employment === 'homemaker' && r.chance(0.03)) st.flags.inLabor = true;
    if (e.employment === 'not_working' || e.employment === 'child' || e.employment === 'student' || (e.employment === 'homemaker' && st.flags.inLabor)) {
      if (st.flags.inLabor) {
        if (r.chance(1 - unemp)) {
          const agri = agricultureShare(this.ds.num(code, 'gdp', Math.min(st.year, 2100), 5000));
          e.occupation = occupationFor(r, { educationYears: st.educationYears, urban: st.current.urban, agriShare: agri, sex: s, year: st.year });
          e.employment = 'employed';
          this.log('career', `${st.flags.hadJob ? 'Снова работает' : 'Первая работа'}: ${e.occupation}.`, 'statistic', st.flags.hadJob ? 1 : 2);
          st.flags.hadJob = true;
        } else if (!st.flags.searching) {
          st.flags.searching = true; e.employment = 'unemployed';
          this.log('career', 'Ищет работу — найти её непросто.', 'statistic', 1);
        }
      } else if (st.age >= 18 || st.partners.some((x) => x.married)) {
        if (e.employment !== 'homemaker') this.log('career', 'Занимается домом и семьёй.', 'statistic', 1);
        e.employment = 'homemaker';
      }
    } else if (e.employment === 'unemployed') {
      if (r.chance(0.55)) {
        e.employment = 'employed';
        const agri = agricultureShare(this.ds.num(code, 'gdp', Math.min(st.year, 2100), 5000));
        e.occupation = e.occupation ?? occupationFor(r, { educationYears: st.educationYears, urban: st.current.urban, agriShare: agri, sex: s, year: st.year });
        this.log('career', `${g(s, 'Нашёл', 'Нашла')} работу: ${e.occupation}.`, 'statistic', 1);
        this.bump('stress', -0.1);
      }
    } else if (e.employment === 'employed' || e.employment === 'self_employed') {
      if (r.chance(unemp * 0.5)) {
        e.employment = 'unemployed';
        this.log('career', `Потерял${g(s, '', 'а')} работу.`, 'statistic', 2);
        this.bump('stress', 0.2); this.bump('happiness', -0.08);
        this.shocks.push({ until: st.year, factor: 0.7 });
      } else if (r.chance(0.05 + 0.02 * c.personality.conscientiousness)) {
        this.adultZ += 0.25;
        this.log('career', 'Повышение на работе.', 'fiction', 1);
        this.bump('confidence', 0.08);
      } else if (e.employment === 'employed' && st.age < 55 && privateBusinessAllowed(code, st.year) && r.chance(0.008 * (1 + Math.max(0, c.personality.openness)))) {
        e.employment = 'self_employed';
        this.log('career', `Открыл${g(s, '', 'а')} собственное дело.`, 'fiction', 2);
        this.adultZ += r.normal(0.1, 0.6);
      } else if (r.chance(0.02)) {
        const agri = agricultureShare(this.ds.num(code, 'gdp', Math.min(st.year, 2100), 5000));
        const n = occupationFor(r, { educationYears: st.educationYears, urban: st.current.urban, agriShare: agri, sex: s, year: st.year });
        if (n !== e.occupation) { this.log('career', `Сменил${g(s, '', 'а')} профессию: теперь ${n}.`, 'fiction', 1); e.occupation = n; }
      }
    }
    // решение о переезде в город (если живёт в деревне)
    if (!st.current.urban && st.age >= 18 && st.age <= 35 && !st.flags.askedMove && r.chance(0.12)) {
      st.flags.askedMove = true;
      this.ask({ id: 'move_city', prompt: 'Знакомые зовут в город: там больше работы, но всё чужое.', options: [
        { id: 'move', label: 'Переехать в город' }, { id: 'stay', label: 'Остаться дома' },
      ], auto: c.personality.openness > 0 ? 'move' : 'stay' });
    }
    // дом: от родителей к своему жилью
    if (e.housing === 'parents' && st.age >= 18 && r.chance(st.partners.some((x) => x.married && !x.endedYear) ? 0.5 : 0.12)) {
      e.housing = e.percentile > 0.6 && r.chance(0.4) ? 'own' : st.current.urban ? 'rent' : 'own';
      this.log('social', `${g(s, 'Съехал', 'Съехала')} от родителей — ${e.housing === 'own' ? 'своё жильё' : 'съёмная квартира'}.`, 'fiction', 1);
    }
    // сбережения и долги (в месячных доходах)
    if (e.incomePerDay > POVERTY_LINE * 2) e.savings += clamp(0.4 + 0.3 * c.personality.conscientiousness, 0, 1.5);
    else e.debt += r.chance(0.2) ? 1 : 0;
    this.updatePercentile();
  }

  private updatePercentile() {
    const st = this.state;
    if (st.age < 18) return;
    const r = this.r('pct');
    this.adultZ = 0.92 * this.adultZ + r.normal(0, 0.18);
    st.economy.percentile = clamp(normCdf(this.adultZ), 0.005, 0.995);
  }

  private social() {
    const st = this.state; const c = this.character; const r = this.r('social'); const s = this.sex;
    const code = st.current.country; const region = this.ds.country(code).region;
    // друзья (вымышленная динамика)
    if (st.age >= 3 && r.chance(0.08 + 0.04 * c.personality.extraversion)) {
      this.bump('friends', 0.12);
      if (st.age >= 5 && r.chance(0.3)) this.log('social', r.pick(['Появился лучший друг.', 'Новая компания друзей.', 'Сдружился с соседями.'.replace('Сдружился', g(s, 'Сдружился', 'Сдружилась'))]), 'fiction', 0);
    } else if (st.age >= 10 && r.chance(0.04)) { this.bump('friends', -0.1); }
    if (st.age >= 12 && r.chance(0.03 + 0.02 * c.personality.openness)) {
      const hobby = r.pick(['музыка', 'футбол', 'рисование', 'шахматы', 'чтение', 'танцы', 'рыбалка', 'садоводство', 'кулинария', 'фотография', 'вязание', 'походы']);
      if (!st.flags[`hobby:${hobby}`]) { st.flags[`hobby:${hobby}`] = st.year; this.log('social', `Новое увлечение — ${hobby}.`, 'fiction', 0); }
    }
    // партнёр: интенсивность так, чтобы медиана возраста первого брака совпала со статистикой страны
    const current = st.partners.find((p) => !p.endedYear);
    const marriageF = this.ds.num(code, 'marriageF', Math.min(st.year, 2026), 23);
    const median = s === 'F' ? marriageF : marriageF + 3; // мужчины в среднем на ~3 года старше (оценка UN)
    if (!current && st.age >= 15) {
      const firstTime = st.partners.length === 0;
      const h = firstTime ? (st.age < median + 15 ? Math.LN2 / Math.max(1, median - 15) : 0.02) : st.age < 60 ? 0.06 : st.age < 75 ? 0.01 : 0.002;
      if (r.chance(h)) this.newPartner(r);
    } else if (current) {
      // свадьба
      if (!current.married && r.chance(region === 'europe_central_asia' || region === 'america' ? 0.3 : 0.7)) {
        current.married = true; current.marriedYear = st.year;
        this.log('social', `Свадьба. ${current.sex === 'M' ? 'Муж' : 'Жена'} — ${current.name}.`, 'statistic', 2);
        if (st.economy.housing === 'parents' && r.chance(0.6)) st.economy.housing = st.current.urban ? 'rent' : 'own';
        this.bump('happiness', 0.1); this.bump('romance', 0.2);
      }
      // смерть партнёра — по таблице смертности
      const pAge = st.age + (current.sex === 'M' ? 3 : -3);
      if (r.chance(this.mort.q(code, current.sex, Math.min(st.year, 2100), clamp(pAge, 0, 110)))) {
        current.endedYear = st.year; current.endReason = 'death';
        this.log('social', `${current.sex === 'M' ? 'Умер муж' : 'Умерла жена'}${current.married ? '' : ' (партнёр)'} — ${current.name}.`, 'statistic', 3);
        this.bump('happiness', -0.3); this.bump('stress', 0.25);
      } else if (r.chance(current.married ? divorceHazard(region, st.year) * 1.5 : 0.08)) {
        current.endedYear = st.year; current.endReason = current.married ? 'divorce' : 'breakup';
        this.log('social', current.married ? `Развод (${current.name}).` : `Расставание (${current.name}).`, current.married ? 'estimate' : 'fiction', 2);
        this.bump('happiness', -0.12); this.bump('stress', 0.15);
      }
      this.children(current, r);
    }
    // дети персонажа тоже подвержены смертности своей страны и эпохи
    for (const ch of st.children) {
      if (!ch.alive || ch.birthYear >= st.year) continue;
      if (r.chance(this.mort.q(code, ch.sex, Math.min(st.year, 2100), st.year - ch.birthYear))) {
        ch.alive = false; ch.deathYear = st.year;
        this.log('family', `Умер${ch.sex === 'F' ? 'ла дочь' : ' сын'} ${ch.name} (${st.year - ch.birthYear === 0 ? 'младенцем' : `${st.year - ch.birthYear} ${plural(st.year - ch.birthYear, 'год', 'года', 'лет')}`}).`, 'statistic', 3);
        this.bump('happiness', -0.3); this.bump('stress', 0.3);
      }
    }
    st.stats.romance = clamp(current && !current.endedYear ? st.stats.romance * 0.95 + 0.05 : st.stats.romance * 0.8, 0, 1);
    // родственники
    if (st.age >= 25 && r.chance(0.02)) this.log('social', 'Снова наладил(ась) общение с давно забытыми родственниками.'.replace('наладил(ась)', g(s, 'наладил', 'наладила')), 'fiction', 0);
  }

  newPartner(r: Rng) {
    const st = this.state; const s = this.sex;
    const ps: Sex = s === 'M' ? 'F' : 'M';
    const set = NAMES[this.character.culture] ?? NAMES.anglo;
    const pool = ps === 'M' ? set.male : set.female;
    const name = this.freshName(r, pool);
    const p: Partner = { name, sex: ps, since: st.year, married: false };
    st.partners.push(p);
    this.log('social', `${st.partners.length === 1 ? 'Первая любовь' : 'Новые отношения'}: ${name}.`, 'fiction', st.partners.length === 1 ? 2 : 1);
    this.bump('happiness', 0.08);
    if (!this.personalTarget) {
      // желаемое число детей — по рождаемости страны, когда персонажу ~28 лет
      const tfr = this.ds.num(st.current.country, 'tfr', Math.min(this.character.birth.year + 28, 2100), 2.5);
      this.personalTarget = Math.max(0, Math.round(r.normal(tfr * 1.08, Math.sqrt(tfr) * 0.9)));
      st.flags.childTarget = this.personalTarget;
    }
  }

  private children(p: Partner, r: Rng) {
    const st = this.state; const s = this.sex;
    const womanAge = s === 'F' ? st.age : st.age - 3;
    if (womanAge < 16 || womanAge > 45) return;
    if (st.children.length >= this.personalTarget) return;
    const last = st.children[st.children.length - 1];
    if (last && st.year - last.birthYear < 2) return;
    if (!r.chance(p.married ? 0.4 : 0.15)) return;
    const cs: Sex = r.chance(0.512) ? 'M' : 'F';
    const set = NAMES[this.character.culture] ?? NAMES.anglo;
    const name = this.freshName(r, (cs === 'M' ? set.maleModern ?? set.male : set.femaleModern ?? set.female));
    st.children.push({ name, sex: cs, birthYear: st.year, alive: true, rr: 1 });
    st.flags.gaveBirthYear = s === 'F' ? st.year : (st.flags.gaveBirthYear ?? 0);
    this.log('family', `Родил${cs === 'M' ? 'ся сын' : 'ась дочь'} — ${name}.`, 'statistic', 3);
    this.bump('happiness', 0.12); this.bump('stress', 0.08);
    if (st.children.length === this.personalTarget && st.children.length >= 2 && !this.opts.mortalityOnly && r.chance(0.5)) {
      this.ask({ id: 'children', prompt: 'Хотите ли вы ещё детей?', options: [{ id: 'more', label: 'Да, ещё одного' }, { id: 'stop', label: 'Нет, нам достаточно' }], auto: 'stop' });
    }
  }

  private environment() {
    const st = this.state; const r = this.r('env'); const code = st.current.country;
    const pop = this.ds.num(code, 'pop', st.year, 1e7);
    const y = Math.min(st.year, 2026);
    const types: [string, 'quakeAff' | 'floodAff' | 'stormAff' | 'droughtAff', string][] = [
      ['quake', 'quakeAff', 'Землетрясение'], ['flood', 'floodAff', 'Наводнение'], ['storm', 'stormAff', 'Ураган'], ['drought', 'droughtAff', 'Засуха'],
    ];
    for (const [k, key, label] of types) {
      const affected = this.ds.get(code, key, st.year > 2026 ? st.year : y)?.v ?? 0;
      const p = clamp(affected / pop, 0, 0.5);
      if (p > 0 && r.chance(p)) {
        const sev = r.next();
        const what = sev < 0.7 ? r.pick(['пострадали дом и хозяйство', 'на время пропали вода и свет', 'семья помогала пострадавшим соседям']) : sev < 0.95 ? 'семье пришлось на время покинуть дом' : 'семья потеряла почти всё имущество';
        this.log('environment', `${label}: ${what}.`, 'statistic', sev < 0.7 ? 1 : 2);
        this.bump('stress', 0.05 + 0.3 * sev);
        if (sev >= 0.7) this.shocks.push({ until: st.year + (sev > 0.95 ? 1 : 0), factor: sev > 0.95 ? 0.6 : 0.85 });
        void k;
      }
    }
    // крупные смертоносные бедствия упоминаем как контекст
    const deaths = (['quakeDeaths', 'floodDeaths', 'stormDeaths', 'tsunamiDeaths'] as const).map((k2) => [k2, this.ds.get(code, k2, y)?.v ?? 0] as const);
    for (const [k2, d] of deaths) {
      if (st.year <= 2026 && (d >= 20000 || (d >= 1000 && d / pop > 5e-6)) && st.age >= 6 && !st.flags[`disaster:${k2}:${st.year}`]) {
        st.flags[`disaster:${k2}:${st.year}`] = true;
        const name = { quakeDeaths: 'землетрясения', floodDeaths: 'наводнений', stormDeaths: 'урагана', tsunamiDeaths: 'цунами' }[k2];
        this.log('environment', `Страна пережила катастрофу: из-за ${name} погибли около ${fmtInt(d)} человек (EM-DAT).`, 'statistic', 0);
      }
    }
  }

  private technology() {
    const st = this.state; const r = this.r('tech'); const s = this.sex;
    if (st.flags.internet || st.age < 6) return;
    const net = this.ds.get(st.current.country, 'net', Math.min(st.year, 2024));
    if (!net || st.year < 1990 || net.v < 1) return;
    // доступ к интернету раньше получают более обеспеченные: порог по перцентилю дохода + шум
    const share = net.v / 100;
    if (st.economy.percentile + r.normal(0, 0.08) > 1 - share) {
      st.flags.internet = st.year;
      this.log('technology', `Впервые ${g(s, 'вышел', 'вышла')} в интернет (в этот год им пользовались ${Math.round(net.v)}% жителей страны).`, 'statistic', 1);
    }
  }

  private ordinaryYear(before: number) {
    const st = this.state; const r = this.r('ordinary');
    if (st.events.length > before || st.age === 0) return;
    const a = st.age; const s = this.sex;
    const pool = a < 3 ? ['Первые шаги и первые слова.', 'Растёт, познаёт мир.']
      : a < 6 ? ['Игры во дворе, сказки на ночь.', 'Обычный детский год.']
      : a < 13 ? ['Обычный школьный год.', 'Лето у родственников.', 'Год прошёл спокойно.']
      : a < 18 ? ['Обычный год подростка: учёба, друзья, первые секреты.', 'Год прошёл без особых событий.']
      : a < 61 ? ['Обычный год: работа, дом, близкие.', 'Год прошёл спокойно.', 'Ничего особенного — просто жизнь.']
      : ['Спокойный год.', 'Год с семьёй и внуками.'.replace(' и внуками', st.children.length ? ' и внуками' : ''), 'Тихий год, больше времени дома.'];
    if (r.chance(0.35)) this.log('social', r.pick(pool), 'fiction', 0);
    void s;
  }

  private mortality() {
    const st = this.state; const c = this.character;
    const code = st.current.country;
    const y = this.opts.periodYear ?? Math.min(st.year, 2100);
    let q = this.mort.q(code, this.sex, y, st.age);
    if (!this.opts.neutralMortality) {
      const rr = incomeRR(st.economy.percentile) * constitutionRR(c.constitution) * lifestyleRR(st);
      q = 1 - Math.pow(1 - q, rr);
    }
    const r = this.r('death');
    if (r.chance(q)) {
      const frac = st.age === 0 ? Math.pow(r.next(), 1 / (1 / A0 - 1)) : r.next(); // E[frac]=A0 для младенцев
      const ageExact = st.age + frac;
      const cause = this.opts.mortalityOnly
        ? { cause: '—', group: '—', origin: 'statistic' as Origin }
        : causeOfDeath(r, this.ds, code, this.sex, y, st.age, q, { gaveBirth: st.flags.gaveBirthYear === st.year });
      st.alive = false;
      const deathYear = st.year;
      st.death = { year: deathYear, age: st.age, ageExact, cause: cause.cause, causeGroup: cause.group, origin: cause.origin };
      if (!this.opts.mortalityOnly) {
        const ageTxt = st.age === 0 ? 'в младенчестве' : `в возрасте ${st.age} ${plural(st.age, 'года', 'лет', 'лет')}`;
        this.log('death', `${g(this.sex, 'Умер', 'Умерла')} ${ageTxt}. Причина: ${cause.cause}.`, cause.origin, 3);
      }
    }
  }
}

function cohortMean(life: Life): number {
  const c = life.character;
  return life.ds.num(c.country, c.sex === 'F' ? 'schoolF' : 'schoolM', c.birth.year + 30, 8);
}

export function plural(n: number, one: string, few: string, many: string): string {
  const n10 = n % 10, n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
  return many;
}
export const fmtInt = (n: number) => Math.round(n).toLocaleString('ru-RU');
export const fmtMoney = (perDay: number) => `$${perDay < 10 ? perDay.toFixed(2) : Math.round(perDay)}`;
