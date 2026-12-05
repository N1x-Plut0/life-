// Развилки жизни: реалистичные выборы с вероятностными последствиями.
// Каждая развилка появляется только там, где она возможна (возраст, страна, эпоха, доход, семья),
// а исход выбора не предрешён: тот же выбор может закончиться по-разному.
import type { Life } from './engine';
import type { LifeState, Sex } from './types';
import type { Rng } from './rng';
import { clamp } from './math';
import { privateBusinessAllowed } from './engine';
import { countryNameRu } from './generator';

type Opt = { id: string; label: string; hint?: string };
export interface Dilemma {
  id: string;
  once?: boolean;
  cooldown?: number;
  when: (L: Life, st: LifeState) => boolean;
  chance: number | ((L: Life, st: LifeState) => number);
  prompt: (L: Life, st: LifeState) => string;
  options: (L: Life, st: LifeState) => Opt[];
  auto: (L: Life, st: LifeState) => string;
  resolve: (L: Life, st: LifeState, choice: string, r: Rng) => void;
}

const g = (s: Sex, m: string, f: string) => (s === 'M' ? m : f);
const P = (L: Life) => L.character.personality;
const working = (st: LifeState) => st.economy.employment === 'employed' || st.economy.employment === 'self_employed';
const single = (L: Life) => !L.partner();
const married = (L: Life) => !!L.partner()?.married;
const year = (st: LifeState) => Math.min(st.year, 2100);

/** Срочная служба по призыву: страна и последний год призыва (оценка по открытым источникам). */
const CONSCRIPTION: Record<string, number> = {
  rus: 2100, ukr: 2100, blr: 2100, kaz: 2100, uzb: 2100, tkm: 2100, tjk: 2100, kgz: 2100, arm: 2100, aze: 2100, geo: 2100, mda: 2100,
  kor: 2100, prk: 2100, isr: 2100, tur: 2100, egy: 2100, irn: 2100, vnm: 2100, grc: 2100, cyp: 2100, che: 2100, aut: 2100, fin: 2100, nor: 2100, dnk: 2100, est: 2100, sgp: 2100, cub: 2100,
  deu: 2011, fra: 2001, ita: 2004, esp: 2001, prt: 2004, pol: 2008, cze: 2004, svk: 2005, hun: 2004, rou: 2006, bgr: 2007, swe: 2009, nld: 1996, bel: 1994,
  lva: 2006, ltu: 2008, srb: 2010, hrv: 2007, mkd: 2006, alb: 2010, arg: 1994, bra: 2100, mex: 2100, col: 2100, chl: 2005, tha: 2100, twn: 2100,
};
const conscripts = (code: string, y: number) => (CONSCRIPTION[code] ?? 0) >= y;

/** Выезд за границу был почти закрыт (оценка). */
const EXIT_CLOSED: [string[], number][] = [
  [['rus', 'ukr', 'blr', 'mda', 'est', 'lva', 'ltu', 'geo', 'arm', 'aze', 'kaz', 'uzb', 'tkm', 'kgz', 'tjk'], 1988],
  [['cze', 'svk', 'rou', 'bgr', 'alb', 'mng', 'pol', 'hun'], 1988], [['chn'], 1985], [['vnm', 'lao', 'khm'], 1988], [['prk'], 2100], [['cub'], 2012],
];
const exitOpen = (code: string, y: number) => !EXIT_CLOSED.some(([cs, until]) => cs.includes(code) && y <= until);

/** Куда чаще всего уезжают из региона (страны, которые грузятся заранее). */
export const DESTINATIONS = ['usa', 'deu', 'gbr', 'fra', 'esp', 'ita', 'can', 'rus', 'isr', 'sau', 'are', 'zaf', 'aus', 'jpn', 'kor'];
const BY_REGION: Record<string, string[]> = {
  europe_central_asia: ['deu', 'gbr', 'fra', 'esp', 'ita', 'usa', 'can'],
  america: ['usa', 'esp', 'can'],
  middle_east_north_africa: ['deu', 'fra', 'sau', 'are', 'gbr'],
  south_asia: ['are', 'sau', 'gbr', 'usa', 'can'],
  sub_saharan_africa: ['fra', 'gbr', 'zaf', 'usa'],
  east_asia_pacific: ['usa', 'aus', 'jpn', 'kor', 'can'],
};
const EX_USSR = ['rus', 'ukr', 'blr', 'mda', 'est', 'lva', 'ltu', 'geo', 'arm', 'aze', 'kaz', 'uzb', 'tkm', 'kgz', 'tjk'];
function destination(L: Life, st: LifeState): string | undefined {
  const code = st.current.country; const y = year(st);
  let pool = EX_USSR.includes(code) ? ['rus', 'deu', 'isr', 'usa'] : BY_REGION[L.ds.country(code).region] ?? ['usa'];
  const gdp = L.ds.num(code, 'gdp', y, 5000);
  pool = pool.filter((c) => c !== code && L.ds.hasCountry(c) && L.ds.num(c, 'gdp', y, 0) > gdp * 1.6);
  if (!pool.length) return undefined;
  return pool[Math.floor(((st.character.birth.year * 31 + st.age * 7) % 97) / 97 * pool.length)];
}

/** Образ жизни меняет риск смерти (относительные риски из эпидемиологии, округлённо). */
export function lifestyleRR(st: LifeState): number {
  const f = st.flags; const a = st.age; let rr = 1;
  if (f.smoker && a >= 35) rr *= f.quitSmoking && st.year - Number(f.quitSmoking) >= 10 ? 1.15 : f.quitSmoking ? 1.4 : 1.8;
  if (f.heavyDrinker && a >= 30) rr *= 1.4;
  if (f.active && a >= 30) rr *= 0.85;
  if (f.checkups && a >= 40) rr *= 0.95;
  return rr;
}

const D: Dilemma[] = [
  // ——— детство ———
  {
    id: 'kid_club', once: true, when: (L, st) => st.age >= 7 && st.age <= 11 && st.inSchool, chance: 0.35,
    prompt: () => 'После уроков можно чем-то заняться. Чем?',
    options: (L, st) => [
      { id: 'sport', label: 'Спортивная секция' }, { id: 'art', label: st.year < 1990 ? 'Кружок рисования или музыки' : 'Музыка или рисование' },
      { id: 'books', label: 'Читать и решать задачки' }, { id: 'yard', label: 'Гулять во дворе с ребятами' },
    ],
    auto: (L) => (P(L).extraversion > 0.5 ? 'sport' : P(L).openness > 0.5 ? 'art' : P(L).conscientiousness > 0.5 ? 'books' : 'yard'),
    resolve: (L, st, c, r) => {
      const poor = st.economy.percentile < 0.2 && c !== 'yard' && c !== 'books' && r.chance(0.5);
      if (poor) { L.log('social', 'Семье секция оказалась не по карману — пришлось обойтись двором.', 'estimate', 1); L.bump('friends', 0.08); return; }
      if (c === 'sport') { L.bump('health', 0.05); L.bump('friends', 0.1); st.flags.active = true; L.log('social', r.chance(0.15) ? 'Секция затянула: первые соревнования и медаль.' : 'Тренировки три раза в неделю — сил стало больше.', 'fiction', 1); }
      if (c === 'art') { L.bump('happiness', 0.06); L.bump('skills', 0.05); st.flags['hobby:музыка и рисование'] = st.year; L.log('social', r.chance(0.2) ? 'Педагог говорит, что есть талант.' : 'Новое увлечение — музыка и рисование.', 'fiction', 1); }
      if (c === 'books') { L.bump('skills', 0.08); if (r.chance(0.35)) { L.character.plannedSchooling += 1; L.log('education', 'Учёба пошла легче, учителя хвалят.', 'fiction', 1); } }
      if (c === 'yard') { L.bump('friends', 0.15); L.bump('happiness', 0.05); }
    },
  },
  {
    id: 'kid_bully', once: true, when: (L, st) => st.age >= 8 && st.age <= 13 && st.inSchool, chance: 0.18,
    prompt: () => 'Одноклассники травят новенького. Все смотрят, что будешь делать ты.',
    options: () => [{ id: 'defend', label: 'Заступиться' }, { id: 'teacher', label: 'Рассказать учителю' }, { id: 'silent', label: 'Не вмешиваться' }],
    auto: (L) => (P(L).agreeableness + P(L).extraversion > 0.6 ? 'defend' : P(L).conscientiousness > 0.4 ? 'teacher' : 'silent'),
    resolve: (L, st, c, r) => {
      if (c === 'defend') {
        if (r.chance(0.6)) { L.bump('confidence', 0.12); L.bump('friends', 0.08); L.log('social', 'Заступил(ась) — травля прекратилась, а новенький стал другом.'.replace('Заступил(ась)', g(L.sex, 'Заступился', 'Заступилась')), 'fiction', 1); }
        else { L.bump('friends', -0.1); L.bump('stress', 0.1); L.log('social', 'Заступиться удалось, но теперь достаётся и тебе. Пара тяжёлых месяцев.', 'fiction', 1); }
      } else if (c === 'teacher') { L.bump('confidence', 0.03); L.log('social', r.chance(0.5) ? 'Учитель вмешался, стало спокойнее.' : 'Учитель отмахнулся. Взрослые не всегда помогают.', 'fiction', 0); }
      else { L.bump('stress', 0.03); }
    },
  },
  {
    id: 'kid_wallet', once: true, when: (L, st) => st.age >= 7 && st.age <= 15, chance: 0.06,
    prompt: () => 'На улице лежит чужой кошелёк с деньгами.',
    options: () => [{ id: 'return', label: 'Найти хозяина' }, { id: 'keep', label: 'Оставить себе' }, { id: 'parents', label: 'Отдать родителям' }],
    auto: (L) => (P(L).agreeableness > 0 ? 'return' : 'keep'),
    resolve: (L, st, c, r) => {
      if (c === 'return') { L.bump('confidence', 0.05); L.log('social', r.chance(0.4) ? 'Хозяйка кошелька расплакалась и подарила конфеты.' : 'Хозяина нашли через соседей. Приятно.', 'fiction', 0); }
      else if (c === 'keep') { L.bump('happiness', 0.03); if (r.chance(0.25)) { L.bump('family', -0.08); L.log('family', 'Родители узнали про кошелёк. Был серьёзный разговор.', 'fiction', 1); } }
      else { L.bump('family', 0.04); }
    },
  },
  {
    id: 'kid_chores', once: true, when: (L, st) => st.age >= 9 && st.age <= 14 && st.inSchool && st.economy.percentile < 0.35, chance: 0.3,
    prompt: () => 'Дома не хватает рук и денег. Родители просят помогать больше — но тогда меньше времени на учёбу.',
    options: () => [{ id: 'help', label: 'Помогать семье' }, { id: 'study', label: 'Уговорить их, что важнее учиться' }],
    auto: (L) => (P(L).conscientiousness > 0.3 ? 'study' : 'help'),
    resolve: (L, st, c, r) => {
      if (c === 'help') { L.bump('family', 0.1); L.shiftEconomy(0.1); if (r.chance(0.5)) L.character.plannedSchooling = Math.max(st.educationYears + 1, L.character.plannedSchooling - 2); L.log('family', 'Много работы по дому и в хозяйстве. Учёба отошла на второй план.', 'estimate', 1); }
      else if (r.chance(0.55)) { L.character.plannedSchooling += 1; L.log('education', 'Родители согласились: учёба важнее. Пришлось доказывать оценками.', 'fiction', 1); }
      else { L.bump('family', -0.05); L.log('family', 'Уговорить не вышло — пришлось помогать.', 'fiction', 0); }
    },
  },
  {
    id: 'kid_pet', once: true, when: (L, st) => st.age >= 5 && st.age <= 14, chance: 0.08,
    prompt: () => 'Во дворе бродит бездомный щенок и идёт за тобой до дома.',
    options: () => [{ id: 'take', label: 'Уговорить родителей оставить' }, { id: 'feed', label: 'Подкармливать во дворе' }],
    auto: (L) => (P(L).agreeableness > 0 ? 'take' : 'feed'),
    resolve: (L, st, c, r) => {
      if (c === 'take' && r.chance(st.economy.percentile < 0.2 ? 0.3 : 0.6)) { st.flags.pet = st.year; L.bump('happiness', 0.1); L.log('family', 'В доме появилась собака. Лучший друг на много лет.', 'fiction', 1); }
      else if (c === 'take') { L.log('family', 'Родители сказали «нет». Щенка забрали соседи.', 'fiction', 0); }
      else { L.bump('happiness', 0.03); }
    },
  },
  // ——— подростки ———
  {
    id: 'teen_exams', when: (L, st) => st.age >= 13 && st.age <= 17 && st.inSchool, chance: 0.25, cooldown: 3,
    prompt: () => 'Скоро важные экзамены. Как готовиться?',
    options: (L, st) => [
      { id: 'cram', label: 'Зубрить вечерами', hint: 'Выше шанс учиться дальше, больше стресса' },
      ...(st.economy.percentile > 0.45 && st.year >= 1990 ? [{ id: 'tutor', label: 'Попросить родителей о репетиторе' }] : []),
      { id: 'balance', label: 'Учиться, но не забывать друзей' }, { id: 'skip', label: 'Как-нибудь сдам' },
    ],
    auto: (L) => (P(L).conscientiousness > 0.7 ? 'cram' : P(L).conscientiousness > -0.3 ? 'balance' : 'skip'),
    resolve: (L, st, c, r) => {
      const ch = L.character;
      if (c === 'cram') { L.bump('stress', 0.12); if (r.chance(0.6)) { ch.plannedSchooling += 1; L.log('education', 'Экзамены сданы на отлично.', 'fiction', 1); } else L.log('education', 'Сдал(а) средне, хотя готовил(ся/ась) много.'.replace('Сдал(а)', g(L.sex, 'Сдал', 'Сдала')).replace('готовил(ся/ась)', g(L.sex, 'готовился', 'готовилась')), 'fiction', 0); }
      if (c === 'tutor') { L.shiftEconomy(-0.03); if (r.chance(0.7)) { ch.plannedSchooling += 1; L.log('education', 'Занятия с репетитором помогли: экзамены сданы хорошо.', 'fiction', 1); } }
      if (c === 'balance') { L.bump('friends', 0.05); if (r.chance(0.35)) ch.plannedSchooling += 1; }
      if (c === 'skip') { L.bump('friends', 0.08); if (r.chance(0.4)) { ch.plannedSchooling = Math.max(st.educationYears + 1, ch.plannedSchooling - 1); L.log('education', 'Экзамены провалены. Планы на учёбу пришлось урезать.', 'fiction', 1); } }
    },
  },
  {
    id: 'teen_smoke', once: true, when: (L, st) => st.age >= 13 && st.age <= 19 && !st.flags.smoker, chance: (L, st) => (L.sex === 'M' ? 0.35 : st.year > 1980 ? 0.2 : 0.08),
    prompt: (L, st) => (st.inSchool ? 'Компания за школой курит и протягивает тебе сигарету.' : 'Друзья курят и протягивают тебе сигарету.'),
    options: () => [{ id: 'try', label: 'Попробовать' }, { id: 'no', label: 'Отказаться' }],
    auto: (L) => (P(L).neuroticism + P(L).extraversion - P(L).conscientiousness > 0.8 ? 'try' : 'no'),
    resolve: (L, st, c, r) => {
      if (c === 'try') {
        L.bump('friends', 0.05);
        if (r.chance(0.45)) { st.flags.smoker = st.year; L.log('health', 'Попробовал(а) сигарету — и втянулся(ась). Курит каждый день.'.replace('Попробовал(а)', g(L.sex, 'Попробовал', 'Попробовала')).replace('втянулся(ась)', g(L.sex, 'втянулся', 'втянулась')), 'estimate', 2); }
        else L.log('health', 'Попробовал(а) — не понравилось.'.replace('Попробовал(а)', g(L.sex, 'Попробовал', 'Попробовала')), 'fiction', 0);
      } else { L.bump('confidence', 0.03); }
    },
  },
  {
    id: 'teen_party', when: (L, st) => st.age >= 15 && st.age <= 22, chance: 0.12, cooldown: 4,
    prompt: () => 'Друзья зовут на вечеринку, где будет алкоголь. Родители против.',
    options: () => [{ id: 'go', label: 'Пойти тайком' }, { id: 'ask', label: 'Договориться с родителями' }, { id: 'stay', label: 'Остаться дома' }],
    auto: (L) => (P(L).extraversion > 0.6 ? 'go' : P(L).agreeableness > 0 ? 'ask' : 'stay'),
    resolve: (L, st, c, r) => {
      if (c === 'go') {
        L.bump('friends', 0.1); L.bump('happiness', 0.05);
        if (r.chance(0.15)) { L.bump('family', -0.12); L.log('family', 'Родители всё узнали. Домашний арест на месяц.', 'fiction', 1); }
        if (r.chance(0.04)) { L.bump('health', -0.08); L.log('health', 'Вечеринка закончилась в травмпункте. Обошлось.', 'fiction', 1); }
        if (r.chance(0.1)) st.flags.heavyDrinker = st.year;
      } else if (c === 'ask') { if (r.chance(0.5)) { L.bump('friends', 0.06); L.bump('family', 0.03); } else L.log('family', 'Родители не отпустили. Обидно.', 'fiction', 0); }
      else L.bump('friends', -0.04);
    },
  },
  {
    id: 'teen_job', when: (L, st) => st.age >= 14 && st.age <= 18 && st.inSchool && st.year >= 1960, chance: 0.18, cooldown: 3,
    prompt: (L, st) => `Летом можно подработать${st.current.urban ? ' — курьером, официантом или на складе' : ' — на сборе урожая'}.`,
    options: () => [{ id: 'work', label: 'Работать всё лето' }, { id: 'rest', label: 'Отдохнуть перед учёбой' }],
    auto: (L) => (P(L).conscientiousness > 0 ? 'work' : 'rest'),
    resolve: (L, st, c, r) => {
      if (c === 'work') { st.economy.savings += 0.5; L.bump('experience', 0.05); L.bump('confidence', 0.05); L.log('career', r.chance(0.5) ? 'Первые заработанные деньги. Купил(а) себе то, о чём давно мечтал(а).'.replace('Купил(а)', g(L.sex, 'Купил', 'Купила')).replace('мечтал(а)', g(L.sex, 'мечтал', 'мечтала')) : 'Лето на подработке: устал(а), но гордится собой.'.replace('устал(а)', g(L.sex, 'устал', 'устала')), 'fiction', 1); }
      else { L.bump('happiness', 0.05); L.bump('energy', 0.05); }
    },
  },
  {
    id: 'teen_crush', once: true, when: (L, st) => st.age >= 14 && st.age <= 19 && single(L), chance: 0.3,
    prompt: (L) => `Очень нравится ${g(L.sex, 'одноклассница', 'одноклассник')}. Признаться?`,
    options: () => [{ id: 'tell', label: 'Признаться' }, { id: 'note', label: 'Написать записку' }, { id: 'hide', label: 'Молчать' }],
    auto: (L) => (P(L).extraversion > 0.3 ? 'tell' : P(L).openness > 0 ? 'note' : 'hide'),
    resolve: (L, st, c, r) => {
      if (c === 'hide') { L.log('social', 'Так и не призналась. Иногда вспоминается.'.replace('призналась', g(L.sex, 'признался', 'призналась')), 'fiction', 0); return; }
      if (r.chance(c === 'tell' ? 0.45 : 0.35)) { L.newPartner(r); L.bump('confidence', 0.1); }
      else { L.bump('happiness', -0.06); L.log('social', 'Ответ — «давай останемся друзьями». Больно, но пережил(а).'.replace('пережил(а)', g(L.sex, 'пережил', 'пережила')), 'fiction', 1); }
    },
  },
  {
    id: 'teen_vocational', once: true, when: (L, st) => st.age >= 14 && st.age <= 16 && st.inSchool && L.character.plannedSchooling >= 9 && L.character.plannedSchooling <= 12, chance: 0.4,
    prompt: () => 'После девятого класса: остаться в школе или пойти в училище и получить профессию?',
    options: () => [{ id: 'school', label: 'Остаться в школе', hint: 'Путь к вузу' }, { id: 'voc', label: 'Училище / колледж', hint: 'Раньше работа и деньги' }],
    auto: (L) => (P(L).openness + P(L).conscientiousness > 0.6 ? 'school' : 'voc'),
    resolve: (L, st, c, r) => {
      if (c === 'school') { L.character.plannedSchooling = Math.max(L.character.plannedSchooling, 11); }
      else { L.character.plannedSchooling = st.educationYears + 3; st.flags.vocational = true; L.log('education', `${g(L.sex, 'Поступил', 'Поступила')} в ${r.pick(['училище', 'техникум', 'колледж'])}: учится на мастера.`, 'statistic', 2); }
    },
  },
  // ——— молодость ———
  {
    id: 'army', once: true, when: (L, st) => L.sex === 'M' && st.age >= 18 && st.age <= 20 && conscripts(st.current.country, st.year), chance: 0.7,
    prompt: (L, st) => `Пришла повестка в армию.${st.inSchool ? ' Пока учишься, положена отсрочка.' : ''}`,
    options: (L, st) => [{ id: 'serve', label: 'Пойти служить' }, ...(st.inSchool ? [{ id: 'defer', label: 'Отсрочка по учёбе' }] : []), { id: 'dodge', label: 'Попробовать «откосить»' }],
    auto: (L, st) => (st.inSchool ? 'defer' : 'serve'),
    resolve: (L, st, c, r) => {
      if (c === 'defer') { L.log('career', 'Отсрочка от армии на время учёбы.', 'statistic', 1); return; }
      if (c === 'dodge' && r.chance(0.5)) { L.bump('stress', 0.1); L.log('career', 'Удалось избежать армии — справкой и нервами.', 'fiction', 1); return; }
      st.flags.served = st.year; L.bump('stress', 0.15); L.bump('friends', 0.05); L.bump('experience', 0.05);
      L.log('career', `${c === 'dodge' ? 'Откосить не вышло. ' : ''}Срочная служба в армии.${r.chance(0.5) ? ' Тяжело, но нашлись друзья на всю жизнь.' : ' Год, который хочется забыть.'}`, 'statistic', 2);
      if (r.chance(0.03)) { L.bump('health', -0.15); L.log('health', 'На службе получил травму.', 'fiction', 2); }
    },
  },
  {
    id: 'job_offer_city', cooldown: 10, when: (L, st) => st.age >= 20 && st.age <= 45 && working(st), chance: 0.07,
    prompt: () => 'Предлагают работу в другом городе: зарплата заметно выше, но придётся всё начинать заново.',
    options: (L) => [{ id: 'go', label: 'Согласиться и переехать' }, { id: 'stay', label: L.partner() ? 'Остаться ради семьи' : 'Остаться' }, { id: 'raise', label: 'Попросить прибавку на нынешней работе' }],
    auto: (L) => (P(L).openness > 0.5 && !L.state.children.length ? 'go' : 'stay'),
    resolve: (L, st, c, r) => {
      if (c === 'go') {
        L.move(st.current.country, true, 'новая работа', 'fiction'); L.shiftEconomy(r.normal(0.35, 0.2));
        if (L.partner() && r.chance(0.2)) { const p = L.partner()!; p.endedYear = st.year; p.endReason = p.married ? 'divorce' : 'breakup'; L.log('social', `Переезд не пережили отношения с ${p.name}.`, 'fiction', 2); }
      } else if (c === 'raise') {
        if (r.chance(0.4)) { L.shiftEconomy(0.15); L.log('career', 'Начальник не захотел терять сотрудника — дали прибавку.', 'fiction', 1); }
        else L.log('career', 'Прибавку не дали. Отношения с начальником испортились.', 'fiction', 1);
      } else L.bump('family', 0.03);
    },
  },
  {
    id: 'emigrate', cooldown: 12, when: (L, st) => st.age >= 18 && st.age <= 45 && exitOpen(st.current.country, st.year) && !!destination(L, st) && st.places.every((p) => p.country === st.character.country),
    chance: (L, st) => clamp(0.03 + 0.04 * (1 - st.economy.percentile), 0, 0.08),
    prompt: (L, st) => `Есть шанс уехать в ${countryNameRu(L.ds, destination(L, st)!)}: там больше платят, но язык чужой и начинать придётся с нуля.`,
    options: () => [{ id: 'go', label: 'Уехать', hint: 'Визу и работу дадут не всем' }, { id: 'stay', label: 'Остаться дома' }],
    auto: (L, st) => (P(L).openness > 0.8 && st.economy.percentile < 0.4 ? 'go' : 'stay'),
    resolve: (L, st, c, r) => {
      if (c !== 'go') return;
      const dest = destination(L, st)!;
      if (!r.chance(0.55)) { L.log('migration', 'Документы на выезд не получилось оформить. Пришлось остаться.', 'estimate', 1); L.bump('stress', 0.08); return; }
      L.move(dest, true, 'эмиграция за лучшей жизнью', 'estimate');
      st.flags.migrant = st.year; L.bump('friends', -0.2); L.bump('stress', 0.15);
      // мигранты в первые годы обычно в нижней части распределения доходов новой страны
      L.shiftEconomy(-0.9 + r.normal(0, 0.3));
      if (st.economy.employment !== 'student') { st.economy.employment = 'not_working'; st.flags.inLabor = true; L.findJob(r); }
      L.log('migration', r.pick(['Первые годы — тяжёлая работа и съёмная комната на троих.', 'Диплом не признали: пришлось работать не по специальности.', 'Помогли земляки: нашлись жильё и работа.']), 'fiction', 1);
    },
  },
  {
    id: 'move_in', once: true, when: (L, st) => st.age >= 18 && !!L.partner() && !L.partner()!.married && st.year - L.partner()!.since >= 1, chance: 0.35,
    prompt: (L) => `${L.partner()!.name} спрашивает: что дальше с нашими отношениями?`,
    options: () => [{ id: 'marry', label: 'Пожениться' }, { id: 'live', label: 'Жить вместе без свадьбы' }, { id: 'wait', label: 'Не торопиться' }, { id: 'end', label: 'Расстаться' }],
    auto: (L, st) => (st.age >= 24 ? 'marry' : 'wait'),
    resolve: (L, st, c, r) => {
      const p = L.partner()!;
      if (c === 'marry') {
        if (r.chance(0.85)) { p.married = true; p.marriedYear = st.year; L.bump('happiness', 0.1); L.bump('romance', 0.2); L.log('social', `Свадьба. ${p.sex === 'M' ? 'Муж' : 'Жена'} — ${p.name}.`, 'statistic', 2); if (st.economy.housing === 'parents') st.economy.housing = st.current.urban ? 'rent' : 'own'; }
        else { p.endedYear = st.year; p.endReason = 'breakup'; L.bump('happiness', -0.15); L.log('social', `${p.name} оказал${p.sex === 'M' ? 'ся' : 'ась'} не готов${p.sex === 'M' ? '' : 'а'} к свадьбе. Расстались.`, 'fiction', 2); }
      } else if (c === 'live') { L.bump('romance', 0.1); if (st.economy.housing === 'parents') st.economy.housing = 'rent'; L.log('social', `Съехались с ${p.name}.`, 'fiction', 1); }
      else if (c === 'end') { p.endedYear = st.year; p.endReason = 'breakup'; L.bump('happiness', -0.08); L.log('social', `Расставание с ${p.name}.`, 'fiction', 2); }
      else if (r.chance(0.25)) { p.endedYear = st.year; p.endReason = 'breakup'; L.log('social', `${p.name} не захотел${p.sex === 'M' ? '' : 'а'} ждать. Расстались.`, 'fiction', 2); }
    },
  },
  {
    id: 'loan_home', cooldown: 15, when: (L, st) => st.age >= 23 && st.age <= 50 && working(st) && st.economy.housing !== 'own' && privateBusinessAllowed(st.current.country, st.year) && st.year >= 1975, chance: 0.12,
    prompt: () => 'Банк готов дать ипотеку на своё жильё. Платить придётся двадцать лет.',
    options: () => [{ id: 'take', label: 'Взять ипотеку' }, { id: 'save', label: 'Копить без долгов' }, { id: 'rent', label: 'Дальше снимать' }],
    auto: (L) => (P(L).conscientiousness > 0 ? 'take' : 'rent'),
    resolve: (L, st, c, r) => {
      if (c === 'take') {
        const ok = r.chance(clamp(0.3 + st.economy.percentile * 0.7, 0.2, 0.95));
        if (!ok) { L.log('economy', 'Банк отказал: доход слишком мал.', 'estimate', 1); return; }
        st.economy.housing = 'own'; st.economy.debt += 24; L.bump('happiness', 0.08); L.bump('stress', 0.08);
        L.log('economy', 'Своё жильё в ипотеку. Ключи в руках — и долг на годы.', 'estimate', 2);
      } else if (c === 'save') { st.economy.savings += 2; }
    },
  },
  {
    id: 'business', cooldown: 15, when: (L, st) => st.age >= 22 && st.age <= 55 && st.economy.employment === 'employed' && privateBusinessAllowed(st.current.country, st.year), chance: (L) => 0.03 + 0.03 * Math.max(0, P(L).openness),
    prompt: () => 'Есть идея своего дела. Рискнуть сбережениями?',
    options: () => [{ id: 'start', label: 'Открыть своё дело', hint: 'Половина малых фирм закрывается за пять лет' }, { id: 'side', label: 'Попробовать по вечерам, не увольняясь' }, { id: 'no', label: 'Не рисковать' }],
    auto: (L) => (P(L).openness > 1 ? 'start' : P(L).openness > 0.3 ? 'side' : 'no'),
    resolve: (L, st, c, r) => {
      if (c === 'no') return;
      const x = r.next();
      if (c === 'start') {
        st.economy.employment = 'self_employed'; st.economy.savings = Math.max(0, st.economy.savings - 6);
        if (x < 0.5) { L.shiftEconomy(-0.4); st.economy.debt += 6; st.flags.bizFailed = st.year; L.bump('stress', 0.2); L.log('career', 'Своё дело не пошло: закрылось через пару лет, остались долги.', 'estimate', 2); st.economy.employment = 'unemployed'; }
        else if (x < 0.88) { L.shiftEconomy(0.25); L.log('career', `${g(L.sex, 'Открыл', 'Открыла')} своё дело — небольшое, но своё.`, 'estimate', 2); }
        else { L.shiftEconomy(1.1); L.bump('confidence', 0.15); L.log('career', 'Своё дело выстрелило: компания растёт, нанимает людей.', 'fiction', 3); }
      } else {
        L.bump('energy', -0.1);
        if (x < 0.6) L.log('career', 'Подработка по вечерам не окупилась — бросил(а).'.replace('бросил(а)', g(L.sex, 'бросил', 'бросила')), 'fiction', 1);
        else { L.shiftEconomy(0.15); L.log('career', 'Подработка по вечерам приносит стабильный доход.', 'fiction', 1); }
      }
    },
  },
  {
    id: 'friend_loan', cooldown: 10, when: (L, st) => st.age >= 20 && st.economy.savings > 1, chance: 0.06,
    prompt: () => 'Старый друг просит крупную сумму в долг. Обещает вернуть через полгода.',
    options: () => [{ id: 'lend', label: 'Дать в долг' }, { id: 'part', label: 'Дать часть' }, { id: 'no', label: 'Отказать' }],
    auto: (L) => (P(L).agreeableness > 0.5 ? 'lend' : 'part'),
    resolve: (L, st, c, r) => {
      if (c === 'no') { L.bump('friends', -0.08); return; }
      const sum = c === 'lend' ? 2 : 0.7;
      if (r.chance(0.55)) { L.bump('friends', 0.08); L.log('social', 'Друг вернул долг вовремя. Дружба крепче.', 'fiction', 0); }
      else { st.economy.savings = Math.max(0, st.economy.savings - sum); L.bump('friends', -0.15); L.log('social', 'Друг так и не вернул деньги. Ни денег, ни друга.', 'fiction', 1); }
    },
  },
  {
    id: 'dating_online', once: true, when: (L, st) => st.age >= 20 && st.age <= 55 && single(L) && st.year >= 2010 && !!st.flags.internet, chance: 0.2,
    prompt: () => 'Все вокруг знакомятся в приложениях. Попробовать?',
    options: () => [{ id: 'try', label: 'Завести анкету' }, { id: 'friends', label: 'Попросить друзей познакомить' }, { id: 'no', label: 'Не сейчас' }],
    auto: (L) => (P(L).openness > 0 ? 'try' : 'friends'),
    resolve: (L, st, c, r) => {
      if (c === 'no') return;
      if (r.chance(c === 'try' ? 0.4 : 0.3)) L.newPartner(r);
      else L.log('social', c === 'try' ? 'Десятки переписок и пара неловких свиданий.' : 'Знакомство не сложилось.', 'fiction', 0);
    },
  },
  {
    id: 'further_study', once: true, when: (L, st) => st.age >= 22 && st.age <= 40 && !st.inSchool && (st.degree === 'tertiary' || st.degree === 'secondary') && working(st) && st.year >= 1970, chance: 0.08,
    prompt: (L, st) => (st.degree === 'tertiary' ? 'Можно пойти в магистратуру или на второе высшее.' : 'Можно поступить на заочное и получить высшее образование.'),
    options: () => [{ id: 'study', label: 'Учиться по вечерам', hint: 'Пару лет без выходных' }, { id: 'no', label: 'Хватит учёбы' }],
    auto: (L) => (P(L).openness + P(L).conscientiousness > 1 ? 'study' : 'no'),
    resolve: (L, st, c, r) => {
      if (c === 'no') return;
      if (r.chance(0.7)) { st.educationYears += st.degree === 'tertiary' ? 2 : 4; st.degree = st.degree === 'tertiary' ? 'postgraduate' : 'tertiary'; L.shiftEconomy(0.3); L.bump('stress', 0.1); L.log('education', `Учёба без отрыва от работы — и новый диплом.`, 'estimate', 2); }
      else { L.bump('stress', 0.15); L.log('education', 'Совмещать учёбу и работу не вышло — бросил(а) на втором курсе.'.replace('бросил(а)', g(L.sex, 'бросил', 'бросила')), 'fiction', 1); }
    },
  },
  // ——— взрослая жизнь ———
  {
    id: 'promotion', cooldown: 8, when: (L, st) => st.age >= 28 && st.age <= 58 && st.economy.employment === 'employed', chance: 0.07,
    prompt: () => 'Предлагают стать руководителем: больше денег, больше ответственности и нервов.',
    options: () => [{ id: 'yes', label: 'Согласиться' }, { id: 'no', label: 'Отказаться, мне и так хорошо' }],
    auto: (L) => (P(L).extraversion + P(L).conscientiousness > 0.5 ? 'yes' : 'no'),
    resolve: (L, st, c, r) => {
      if (c === 'yes') { L.shiftEconomy(0.35); L.bump('stress', 0.15); L.bump('confidence', 0.1); L.log('career', r.chance(0.7) ? 'Теперь руководитель. Работы вдвое больше.' : 'Руководить оказалось тяжело: через год попросил(ась) обратно.'.replace('попросил(ась)', g(L.sex, 'попросился', 'попросилась')), 'fiction', 2); }
      else { L.bump('happiness', 0.03); }
    },
  },
  {
    id: 'layoff', cooldown: 12, when: (L, st) => st.age >= 30 && st.age <= 60 && st.economy.employment === 'employed', chance: 0.04,
    prompt: () => 'На работе сокращения. Можно уйти сейчас с выплатой или остаться и надеяться, что не тронут.',
    options: () => [{ id: 'leave', label: 'Взять выплату и уйти' }, { id: 'stay', label: 'Остаться' }, { id: 'retrain', label: 'Уйти и переучиться на новую профессию' }],
    auto: (L) => (P(L).neuroticism > 0.5 ? 'leave' : 'stay'),
    resolve: (L, st, c, r) => {
      if (c === 'stay') { if (r.chance(0.35)) { st.economy.employment = 'unemployed'; L.shock(0.7); L.bump('stress', 0.2); L.log('career', 'Не повезло — сократили и без выплаты.', 'fiction', 2); } else L.log('career', 'Пронесло: сокращение обошло стороной.', 'fiction', 1); return; }
      st.economy.savings += 3; st.economy.employment = 'unemployed';
      if (c === 'retrain') { st.educationYears += 1; L.shiftEconomy(r.normal(0.15, 0.3)); L.log('career', `${g(L.sex, 'Ушёл', 'Ушла')} по сокращению и ${g(L.sex, 'выучился', 'выучилась')} новой профессии.`, 'fiction', 2); }
      else L.log('career', `${g(L.sex, 'Ушёл', 'Ушла')} по сокращению с выплатой.`, 'fiction', 1);
      L.findJob(r);
    },
  },
  {
    id: 'marriage_crisis', cooldown: 10, when: (L, st) => married(L) && st.year - (L.partner()!.marriedYear ?? st.year) >= 3, chance: 0.05,
    prompt: (L) => `С ${L.partner()!.name} всё чаще ссоры. Что делать?`,
    options: () => [{ id: 'talk', label: 'Поговорить по душам' }, { id: 'therapy', label: 'Пойти к семейному психологу' }, { id: 'endure', label: 'Терпеть, само пройдёт' }, { id: 'divorce', label: 'Развестись' }],
    auto: (L) => (P(L).agreeableness > 0 ? 'talk' : 'endure'),
    resolve: (L, st, c, r) => {
      const p = L.partner()!;
      const keep = { talk: 0.7, therapy: 0.8, endure: 0.6, divorce: 0 }[c as 'talk'] ?? 0.6;
      if (r.chance(keep)) { L.bump('romance', c === 'endure' ? -0.05 : 0.1); L.log('social', c === 'endure' ? 'Кризис прошёл, но осадок остался.' : 'Кризис пережили вместе. Стали ближе.', 'fiction', 1); }
      else { p.endedYear = st.year; p.endReason = 'divorce'; L.bump('happiness', -0.12); L.bump('stress', 0.15); L.shiftEconomy(-0.15); L.log('social', `Развод (${p.name}).`, 'estimate', 2); }
    },
  },
  {
    id: 'parent_care', once: true, when: (L, st) => st.age >= 35 && st.age <= 70 && (() => { const f = L.character.family; return [f.mother, f.father].some((x) => x.alive && st.year - x.birthYear >= 72); })(), chance: 0.2,
    prompt: () => 'Пожилой маме или папе нужен постоянный уход.',
    options: (L, st) => [{ id: 'home', label: 'Забрать к себе' }, ...(st.economy.percentile > 0.4 ? [{ id: 'nurse', label: 'Нанять сиделку' }] : []), { id: 'visit', label: 'Навещать по выходным' }],
    auto: (L) => (P(L).agreeableness > 0.3 ? 'home' : 'visit'),
    resolve: (L, st, c, r) => {
      if (c === 'home') { L.bump('family', 0.12); L.bump('stress', 0.15); L.shock(0.9, 2); L.log('family', 'Забрал(а) родителя к себе. Тяжело, но рядом.'.replace('Забрал(а)', g(L.sex, 'Забрал', 'Забрала')), 'estimate', 2); }
      else if (c === 'nurse') { st.economy.savings = Math.max(0, st.economy.savings - 4); L.bump('family', 0.04); L.log('family', 'За родителем присматривает сиделка.', 'estimate', 1); }
      else { L.bump('family', -0.05); if (r.chance(0.3)) L.log('family', 'Совесть грызёт: навещаешь реже, чем хотелось бы.', 'fiction', 0); }
    },
  },
  {
    id: 'checkup', cooldown: 10, when: (L, st) => st.age >= 40 && !st.flags.checkups, chance: 0.08,
    prompt: () => 'Врач советует пройти полное обследование. Времени и денег жалко.',
    options: () => [{ id: 'go', label: 'Пройти обследование' }, { id: 'skip', label: 'Я же здоров(а)' }],
    auto: (L) => (P(L).conscientiousness > 0 ? 'go' : 'skip'),
    resolve: (L, st, c, r) => {
      if (c !== 'go') return;
      st.flags.checkups = st.year;
      if (r.chance(0.12)) { L.bump('stress', 0.1); L.log('health', 'Обследование нашло болезнь на ранней стадии. Лечение помогло.', 'estimate', 2); }
      else L.log('health', 'Обследование: всё в порядке. Теперь раз в год.', 'fiction', 0);
    },
  },
  {
    id: 'quit_smoking', cooldown: 6, when: (L, st) => !!st.flags.smoker && !st.flags.quitSmoking && st.age >= 25, chance: 0.12,
    prompt: () => 'Одышка на лестнице. Пора бросать курить?',
    options: () => [{ id: 'quit', label: 'Бросить' }, { id: 'less', label: 'Курить меньше' }, { id: 'no', label: 'Не сейчас' }],
    auto: (L) => (P(L).conscientiousness > 0.3 ? 'quit' : 'no'),
    resolve: (L, st, c, r) => {
      if (c === 'quit') { if (r.chance(0.35)) { st.flags.quitSmoking = st.year; L.bump('health', 0.05); L.log('health', 'Бросил(а) курить. Насовсем.'.replace('Бросил(а)', g(L.sex, 'Бросил', 'Бросила')), 'estimate', 2); } else L.log('health', 'Бросить не вышло: сорвался(ась) через месяц.'.replace('сорвался(ась)', g(L.sex, 'сорвался', 'сорвалась')), 'estimate', 1); }
      else if (c === 'less') L.bump('health', 0.01);
    },
  },
  {
    id: 'sport', cooldown: 10, when: (L, st) => st.age >= 25 && st.age <= 70 && !st.flags.active, chance: 0.08,
    prompt: () => 'Сидячая жизнь даёт о себе знать. Заняться спортом?',
    options: (L, st) => [{ id: 'run', label: st.year >= 1990 && st.current.urban ? 'Бег или спортзал' : 'Ходить пешком каждый день' }, { id: 'no', label: 'Некогда' }],
    auto: (L) => (P(L).conscientiousness > 0.2 ? 'run' : 'no'),
    resolve: (L, st, c, r) => {
      if (c !== 'run') return;
      if (r.chance(0.5)) { st.flags.active = st.year; L.bump('health', 0.06); L.bump('happiness', 0.04); L.log('health', 'Спорт стал привычкой. Чувствует себя моложе.', 'fiction', 1); }
      else L.log('health', 'Хватило на три недели.', 'fiction', 0);
    },
  },
  {
    id: 'drinking', once: true, when: (L, st) => st.age >= 25 && st.age <= 60 && st.stats.stress > 0.45 && !st.flags.heavyDrinker, chance: 0.08,
    prompt: () => 'Тяжёлый период. Всё чаще хочется снять стресс бутылкой.',
    options: () => [{ id: 'drink', label: 'Немного расслабиться' }, { id: 'talk', label: 'Поговорить с близкими' }, { id: 'doctor', label: 'Обратиться к врачу' }],
    auto: (L) => (P(L).neuroticism > 0.8 ? 'drink' : 'talk'),
    resolve: (L, st, c, r) => {
      if (c === 'drink') { L.bump('stress', -0.05); if (r.chance(0.35)) { st.flags.heavyDrinker = st.year; L.bump('family', -0.1); L.log('health', 'Выпивка стала проблемой.', 'estimate', 2); } }
      else { L.bump('stress', -0.12); L.bump(c === 'talk' ? 'family' : 'health', 0.05); }
    },
  },
  {
    id: 'invest', cooldown: 8, when: (L, st) => st.age >= 25 && st.economy.savings > 3 && st.year >= 1990 && privateBusinessAllowed(st.current.country, st.year), chance: 0.07,
    prompt: (L, st) => (EX_USSR.includes(st.current.country) && st.year <= 1996 ? 'По телевизору обещают огромные проценты: «Купи акции — стань партнёром!»' : 'Куда вложить отложенные деньги?'),
    options: (L, st) => [{ id: 'bank', label: 'Положить в банк' }, { id: 'stocks', label: EX_USSR.includes(st.current.country) && st.year <= 1996 ? 'Вложиться в эти «акции»' : 'Купить акции' }, { id: 'home', label: 'Держать дома' }],
    auto: (L) => (P(L).openness > 0.7 ? 'stocks' : 'bank'),
    resolve: (L, st, c, r) => {
      const e = st.economy;
      if (c === 'stocks') {
        if (EX_USSR.includes(st.current.country) && st.year <= 1996) { e.savings *= 0.1; L.bump('stress', 0.2); L.log('economy', 'Это оказалась финансовая пирамида. Деньги пропали.', 'history', 2); return; }
        const x = r.normal(0.05, 0.25); e.savings *= 1 + x; L.log('economy', x > 0.15 ? 'Акции заметно выросли.' : x < -0.15 ? 'Акции упали — потеряна часть сбережений.' : 'Акции принесли немного.', 'fiction', 1);
      } else if (c === 'bank') { if (r.chance(0.05)) { e.savings *= 0.4; L.log('economy', 'Банк лопнул. Вернули меньше половины.', 'fiction', 2); } else e.savings *= 1.03; }
      else if (r.chance(0.3)) { e.savings *= 0.8; L.log('economy', 'Инфляция съела часть денег «под матрасом».', 'estimate', 1); }
    },
  },
  {
    id: 'kid_university', once: true, when: (L, st) => st.children.some((k) => k.alive && st.year - k.birthYear === 17), chance: 0.6,
    prompt: (L, st) => `${st.children.find((k) => st.year - k.birthYear === 17)!.name} хочет учиться в другом городе. Это дорого.`,
    options: () => [{ id: 'pay', label: 'Оплатить учёбу' }, { id: 'local', label: 'Уговорить учиться рядом' }, { id: 'self', label: 'Пусть пробует сам(а)' }],
    auto: (L, st) => (st.economy.percentile > 0.5 ? 'pay' : 'local'),
    resolve: (L, st, c, r) => {
      if (c === 'pay') { st.economy.savings = Math.max(0, st.economy.savings - 5); L.shock(0.9, 3); L.bump('family', 0.1); L.log('family', 'Отправили ребёнка учиться. Пришлось затянуть пояса.', 'fiction', 1); }
      else if (c === 'local') { L.bump('family', r.chance(0.5) ? 0.05 : -0.1); }
      else { L.bump('family', 0.02); }
    },
  },
  {
    id: 'more_kids', once: true, when: (L, st) => married(L) && st.children.length === 0 && st.age >= 22 && st.age <= 40, chance: 0.15,
    prompt: () => 'Семья спрашивает, когда же дети. А вы сами хотите?',
    options: () => [{ id: 'now', label: 'Да, пора' }, { id: 'later', label: 'Позже, сначала карьера и жильё' }, { id: 'no', label: 'Не хотим детей' }],
    auto: (L) => (P(L).agreeableness > -0.3 ? 'now' : 'later'),
    resolve: (L, st, c) => {
      if (c === 'now') L.wantMoreChildren(1);
      else if (c === 'no') { L.wantMoreChildren(-10); L.bump('family', -0.05); }
    },
  },
  {
    id: 'move_parents', once: true, when: (L, st) => st.age >= 30 && st.age <= 60 && st.places.length > 1 && (L.character.family.mother.alive || L.character.family.father.alive), chance: 0.05,
    prompt: () => 'Родители стареют и живут далеко. Вернуться поближе к ним?',
    options: () => [{ id: 'back', label: 'Переехать ближе' }, { id: 'stay', label: 'Остаться' }],
    auto: (L) => (P(L).agreeableness > 0.5 ? 'back' : 'stay'),
    resolve: (L, st, c, r) => {
      if (c !== 'back') return;
      L.move(st.character.country, L.character.urban, 'вернуться к родителям', 'fiction'); L.bump('family', 0.15); L.shiftEconomy(r.normal(-0.15, 0.2));
    },
  },
  // ——— зрелость и старость ———
  {
    id: 'early_retire', once: true, when: (L, st) => st.age >= 55 && st.age <= 66 && st.economy.employment === 'employed', chance: 0.25,
    prompt: () => 'Можно выйти на пенсию пораньше — пенсия будет меньше.',
    options: () => [{ id: 'retire', label: 'Уйти на пенсию' }, { id: 'work', label: 'Работать, пока могу' }],
    auto: (L, st) => (st.stats.health < 0.5 ? 'retire' : 'work'),
    resolve: (L, st, c) => {
      if (c === 'retire') { st.economy.employment = 'retired'; L.shiftEconomy(-0.35); L.bump('stress', -0.15); L.bump('happiness', 0.05); L.log('career', `${g(L.sex, 'Вышел', 'Вышла')} на пенсию раньше срока.`, 'estimate', 2); }
      else { L.bump('experience', 0.03); }
    },
  },
  {
    id: 'grandkids', once: true, when: (L, st) => st.age >= 50 && st.children.some((k) => k.alive && st.year - k.birthYear >= 22), chance: 0.15,
    prompt: () => 'Дети просят посидеть с внуками, пока они на работе.',
    options: () => [{ id: 'yes', label: 'С радостью' }, { id: 'some', label: 'Иногда, по выходным' }, { id: 'no', label: 'У меня своя жизнь' }],
    auto: (L) => (P(L).agreeableness > 0 ? 'yes' : 'some'),
    resolve: (L, st, c) => {
      if (c === 'yes') { L.bump('family', 0.15); L.bump('happiness', 0.06); L.bump('energy', -0.05); L.log('family', 'Внуки — каждый день. Шумно и счастливо.', 'fiction', 1); }
      else if (c === 'some') L.bump('family', 0.06);
      else { L.bump('family', -0.08); L.bump('happiness', 0.02); }
    },
  },
  {
    id: 'surgery', once: true, when: (L, st) => st.age >= 60 && st.stats.health < 0.55, chance: 0.12,
    prompt: () => 'Врачи предлагают операцию: после неё будет легче, но любая операция в этом возрасте — риск.',
    options: () => [{ id: 'yes', label: 'Согласиться' }, { id: 'no', label: 'Отказаться' }],
    auto: (L) => (P(L).neuroticism > 0.5 ? 'no' : 'yes'),
    resolve: (L, st, c, r) => {
      if (c === 'yes') { if (r.chance(0.85)) { L.bump('health', 0.15); L.log('health', 'Операция прошла успешно.', 'estimate', 2); } else { L.bump('health', -0.12); L.log('health', 'Операция прошла тяжело, восстановление затянулось.', 'estimate', 2); } }
      else { L.bump('health', -0.04); }
    },
  },
  {
    id: 'old_club', once: true, when: (L, st) => st.age >= 62 && st.stats.friends < 0.4, chance: 0.15,
    prompt: () => 'Стало одиноко. Соседка зовёт в клуб для пожилых — танцы, шахматы, огород.',
    options: () => [{ id: 'go', label: 'Пойти' }, { id: 'home', label: 'Лучше дома' }],
    auto: (L) => (P(L).extraversion > -0.3 ? 'go' : 'home'),
    resolve: (L, st, c, r) => {
      if (c === 'go') { L.bump('friends', 0.2); L.bump('happiness', 0.08); if (single(L) && r.chance(0.15)) L.newPartner(r); else L.log('social', 'Новые друзья в клубе. Жизнь снова интересная.', 'fiction', 1); }
      else L.bump('happiness', -0.03);
    },
  },
  {
    id: 'move_to_kids', once: true, when: (L, st) => st.age >= 70 && single(L) && st.children.some((k) => k.alive), chance: 0.15,
    prompt: () => 'Дети зовут переехать к ним.',
    options: () => [{ id: 'move', label: 'Переехать к детям' }, { id: 'stay', label: 'Остаться в своём доме' }],
    auto: (L) => (L.state.stats.health < 0.5 ? 'move' : 'stay'),
    resolve: (L, st, c) => {
      if (c === 'move') { L.bump('family', 0.15); L.bump('friends', -0.1); st.economy.housing = 'shared'; L.log('family', 'Переезд к детям. Рядом внуки.', 'fiction', 2); }
      else L.bump('confidence', 0.03);
    },
  },
];

export const DILEMMAS: readonly Dilemma[] = D;
const BY_ID = new Map(D.map((d) => [d.id, d]));
export const dilemmaById = (id: string) => BY_ID.get(id);
