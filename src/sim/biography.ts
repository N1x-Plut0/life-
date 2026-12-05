// Итоговая биография и статистическое сравнение.
// Не судим жизнь по богатству или долголетию — это короткая человеческая история, а не счёт очков.

import type { Life } from './engine';
import { g, plural, fmtMoney } from './engine';
import { countryNameRu, languageName } from './generator';
import { incomeLabel } from './economy';
import { HISTORY } from '../data/history';
import type { LifeEvent } from './types';

export interface Comparison {
  ageAtDeath: number;
  /** e0 периода в год рождения (UN WPP) — «средняя продолжительность жизни» в новостях. */
  periodE0: number;
  /** Когортная ожидаемая продолжительность жизни (модель по рядам UN WPP, включая прогноз). */
  cohortE0: number;
  /** Доля людей того же пола и поколения, проживших меньше (по модельной таблице). */
  outlivedShare: number;
  educationYears: number;
  cohortEducation: number;
  incomePercentile: number;
  unusual: string[];
}

export interface Biography { title: string; dates: string; paragraphs: string[]; comparison: Comparison; milestones: LifeEvent[] }

export function compare(life: Life): Comparison {
  const st = life.state; const c = life.character;
  const ageAtDeath = st.death?.ageExact ?? st.age;
  const periodE0 = life.ds.num(c.country, c.sex === 'F' ? 'lexF' : 'lexM', c.birth.year, 70);
  const cohortE0 = life.mort.cohortE0(c.country, c.sex, c.birth.year);
  // доля когорты, умершей раньше
  let l = 1;
  for (let x = 0; x < Math.floor(ageAtDeath); x++) l *= 1 - life.mort.q(c.country, c.sex, Math.min(c.birth.year + x, 2100), x);
  const cohortEducation = life.ds.num(c.country, c.sex === 'F' ? 'schoolF' : 'schoolM', c.birth.year + 30, 8);
  const unusual: string[] = [];
  const outlived = 1 - l;
  if (outlived > 0.9) unusual.push(`${g(c.sex, 'прожил', 'прожила')} дольше 90% своего поколения`);
  if (outlived < 0.1 && st.death) unusual.push(`ушёл раньше 90% ровесников`.replace('ушёл', g(c.sex, 'ушёл', 'ушла')));
  if (st.educationYears - cohortEducation > 5) unusual.push('учился заметно дольше сверстников'.replace('учился', g(c.sex, 'учился', 'училась')));
  if (st.places.some((p) => p.country !== c.country)) unusual.push('жизнь в другой стране');
  if (st.children.length >= 6) unusual.push('многодетная семья');
  if (c.family.household === 'institution') unusual.push('детство в детском доме');
  return { ageAtDeath, periodE0, cohortE0, outlivedShare: outlived, educationYears: st.educationYears, cohortEducation, incomePercentile: st.economy.percentile, unusual };
}

export function biography(life: Life): Biography {
  const st = life.state; const c = life.character; const s = c.sex;
  const cmp = compare(life);
  const country = countryNameRu(life.ds, c.country);
  const d = st.death;
  const dates = `${c.birth.day}.${String(c.birth.month).padStart(2, '0')}.${c.birth.year} — ${d ? d.year : '…'}`;
  const p: string[] = [];
  const bornIn = c.stateName === country ? country : `${c.stateName} (ныне ${country})`;
  p.push(`${c.name} ${g(s, 'родился', 'родилась')} в ${c.birth.year} году: ${c.birthplace}, ${bornIn}. Родной язык — ${languageName(c.language)}. Мама — ${c.family.mother.occupation}${c.family.father.present ? ', папа — ' + c.family.father.occupation : ''}; доход семьи — ${Math.round(c.householdPercentile * 100)}-й перцентиль в стране.`);
  const places = [...new Set(st.places.map((x) => x.stateName + (x.urban ? ', город' : ', село')))];
  if (places.length > 1) p.push(`Места жизни: ${places.join(' → ')}.`);
  const edu = st.educationYears === 0 ? 'не учил(ась) в школе'.replace('учил(ась)', g(s, 'учился', 'училась')) : `${st.educationYears} ${plural(st.educationYears, 'год', 'года', 'лет')} учёбы (в среднем у поколения — ${cmp.cohortEducation.toFixed(1).replace('.', ',')})`;
  const jobs = [...new Set(st.events.filter((e) => e.category === 'career' && /работа:|профессию|теперь/.test(e.text)).map((e) => e.text.split(/: |теперь /).pop()!.replace('.', '')))];
  p.push(`Образование: ${edu}.${jobs.length ? ' Работа: ' + jobs.join(', ') + '.' : ''}`);
  const married = st.partners.filter((x) => x.married);
  const fam: string[] = [];
  if (married.length) fam.push(`${married.length === 1 ? 'брак' : married.length + ' брака'} (${married.map((m) => m.name).join(', ')})`);
  else if (st.partners.length) fam.push(`отношения без брака (${st.partners.length})`);
  if (st.children.length) fam.push(`${st.children.length} ${plural(st.children.length, 'ребёнок', 'ребёнка', 'детей')}: ${st.children.map((x) => x.name).join(', ')}`);
  if (fam.length) p.push(`Семья: ${fam.join('; ')}.`);
  p.push(`Экономическое положение в конце жизни: ${incomeLabel(st.economy.incomePerDay)} (около ${fmtMoney(st.economy.incomePerDay)} в день, ${Math.round(cmp.incomePercentile * 100)}-й перцентиль).`);
  const hist = [...new Set(st.events.filter((e) => e.category === 'history' && e.ref && e.weight >= 2 && e.origin === 'fiction').map((e) => HISTORY.find((h) => h.id === e.ref)?.name).filter(Boolean))];
  if (hist.length) p.push(`История, прошедшая через ${g(s, 'его', 'её')} жизнь: ${hist.join('; ')}.`);
  if (d) {
    const ageTxt = d.age === 0 ? 'в младенчестве' : `в ${d.age} ${plural(d.age, 'год', 'года', 'лет')}`;
    p.push(`${g(s, 'Умер', 'Умерла')} ${ageTxt}. Причина: ${d.cause}.`);
    p.push(`Для ${g(s, 'мальчиков', 'девочек')}, родившихся в ${c.birth.year} году в стране, ожидаемая продолжительность жизни по таблицам того года — ${cmp.periodE0.toFixed(1).replace('.', ',')} года; с учётом того, как менялась смертность дальше, — около ${cmp.cohortE0.toFixed(1).replace('.', ',')} года. ${g(s, 'Он прожил', 'Она прожила')} дольше, чем ${Math.round(cmp.outlivedShare * 100)}% ровесников.`);
  }
  if (cmp.unusual.length) p.push(`Что было необычным: ${cmp.unusual.join(', ')}.`);
  const milestones = st.events.filter((e) => e.weight >= 2);
  return { title: c.name, dates, paragraphs: p, comparison: cmp, milestones };
}
