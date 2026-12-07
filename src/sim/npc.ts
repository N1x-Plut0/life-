// Люди вокруг: с кем можно поговорить в каждом месте, и что из этого выходит.
// Разговор тратит немного «свободного времени» года и чуть-чуть меняет жизнь — без чудес.
import type { Life } from './engine';
import type { LifeState, Sex } from './types';
import { Rng } from './rng';
import { NAMES } from '../data/names';

export type Spot = 'house' | 'school' | 'work' | 'park';
export interface Npc { id: string; name: string; role: string; sex: Sex; age: number; spot: Spot }
export interface Topic { id: string; label: string }

const g = (s: Sex, m: string, f: string) => (s === 'M' ? m : f);

function nameFor(L: Life, key: string, sex: Sex): string {
  const set = NAMES[L.character.culture] ?? NAMES.anglo;
  const k = `npc:${key}:${sex}`;
  const known = L.state.flags[k];
  if (typeof known === 'string') return known;
  const name = L.freshName(new Rng(`${L.character.seed}/npcname/${key}`), sex === 'M' ? set.male : set.female);
  L.state.flags[k] = name;
  return name;
}

/** Места, куда можно пойти в этом году. */
export function spots(L: Life): Spot[] {
  const st = L.state; const out: Spot[] = ['house'];
  if (st.inSchool && st.age >= 6) out.push('school');
  if (st.economy.employment === 'employed' || st.economy.employment === 'self_employed') out.push('work');
  if (st.age >= 3) out.push('park');
  return out;
}

export function npcsAt(L: Life, spot: Spot): Npc[] {
  const st = L.state; const c = L.character; const f = c.family; const out: Npc[] = [];
  // на экране показан только что прожитый год
  const y = st.age > 0 ? st.year - 1 : st.year; const me = st.age > 0 ? st.age - 1 : 0;
  if (spot === 'house') {
        for (const p of [f.mother, f.father]) {
      if (!p.alive || (p.role === 'father' && !p.present)) continue;
      out.push({ id: p.role, name: p.role === 'mother' ? 'Мама' : 'Папа', role: p.role === 'mother' ? 'мама' : 'папа', sex: p.sex, age: y - p.birthYear, spot });
    }
    f.siblings.filter((s) => s.alive && s.birthYear <= y).slice(0, 2).forEach((s, i) => out.push({ id: `sib${i}`, name: s.name, role: s.sex === 'M' ? 'брат' : 'сестра', sex: s.sex, age: y - s.birthYear, spot }));
    const p = L.partner();
    if (p) out.push({ id: 'partner', name: p.name, role: p.married ? (p.sex === 'M' ? 'муж' : 'жена') : 'любимый человек'.replace('любимый человек', p.sex === 'M' ? 'парень' : 'девушка'), sex: p.sex, age: me + (p.sex === 'M' ? 2 : -2), spot });
    st.children.filter((k) => k.alive && k.birthYear < y).slice(0, 2).forEach((k, i) => out.push({ id: `kid${i}`, name: k.name, role: k.sex === 'M' ? 'сын' : 'дочь', sex: k.sex, age: y - k.birthYear, spot }));
  }
  if (spot === 'school') {
    const fs: Sex = L.fork('friendsex').chance(0.6) ? c.sex : (c.sex === 'M' ? 'F' : 'M');
    out.push({ id: 'classmate', name: nameFor(L, 'classmate', fs), role: g(fs, 'одноклассник', 'одноклассница'), sex: fs, age: me, spot });
    const ts: Sex = L.fork('teachersex').chance(0.75) ? 'F' : 'M';
    out.push({ id: 'teacher', name: nameFor(L, 'teacher', ts), role: st.age >= 18 ? g(ts, 'преподаватель', 'преподавательница') : g(ts, 'учитель', 'учительница'), sex: ts, age: 45, spot });
  }
  if (spot === 'work') {
    const cs: Sex = L.fork(`colsex:${st.economy.occupation}`).chance(0.5) ? 'M' : 'F';
    out.push({ id: 'colleague', name: nameFor(L, `col:${st.economy.occupation}`, cs), role: 'коллега', sex: cs, age: me, spot });
    if (st.economy.employment === 'employed') {
      const bs: Sex = L.fork(`bosssex:${st.economy.occupation}`).chance(0.65) ? 'M' : 'F';
      out.push({ id: 'boss', name: nameFor(L, `boss:${st.economy.occupation}`, bs), role: g(bs, 'начальник', 'начальница'), sex: bs, age: me + 12, spot });
    }
  }
  if (spot === 'park') {
    const fs: Sex = L.fork('friendsex').chance(0.6) ? c.sex : (c.sex === 'M' ? 'F' : 'M');
    if (st.stats.friends > 0.15 || st.age < 18) out.push({ id: 'friend', name: nameFor(L, 'bestfriend', fs), role: g(fs, 'друг', 'подруга'), sex: fs, age: me, spot });
    const ss: Sex = c.sex === 'M' ? 'F' : 'M';
    const strangerSex: Sex = st.age >= 16 && !L.partner() ? ss : L.fork(`str:${y}`).chance(0.5) ? 'M' : 'F';
    out.push({ id: 'stranger', name: nameFor(L, `stranger:${y}`, strangerSex), role: 'незнакомец'.replace('незнакомец', g(strangerSex, 'незнакомец', 'незнакомка')), sex: strangerSex, age: Math.max(3, me + L.fork(`strage:${y}`).int(-3, 3)), spot });
  }
  return out;
}

export function topics(L: Life, npc: Npc): Topic[] {
  const st = L.state; const a = st.age;
  const t: Topic[] = [];
  switch (npc.id) {
    case 'mother': case 'father':
      t.push({ id: 'chat', label: a < 12 ? 'Рассказать, как прошёл день' : 'Поговорить по душам' });
      if (a >= 8 && a < 25) t.push({ id: 'advice', label: 'Спросить совета о будущем' });
      if (a >= 10 && a < 23) t.push({ id: 'money', label: 'Попросить денег' });
      if (a >= 30) t.push({ id: 'help', label: 'Помочь по хозяйству' });
      if (a >= 12) t.push({ id: 'argue', label: 'Поспорить о своём' });
      break;
    case 'sib0': case 'sib1':
      t.push({ id: 'play', label: a < 14 ? 'Поиграть вместе' : 'Поболтать' }, { id: 'secret', label: 'Поделиться секретом' });
      if (a >= 18) t.push({ id: 'help', label: 'Предложить помощь' });
      break;
    case 'partner':
      t.push({ id: 'evening', label: 'Провести вечер вдвоём' }, { id: 'future', label: L.partner()?.married ? 'Поговорить о детях' : 'Поговорить о будущем' }, { id: 'complain', label: 'Пожаловаться на день' });
      break;
    case 'kid0': case 'kid1':
      t.push({ id: 'play', label: npc.age < 12 ? 'Поиграть' : 'Поговорить' }, { id: 'homework', label: npc.age < 18 ? 'Помочь с уроками' : 'Дать совет' });
      break;
    case 'classmate':
      t.push({ id: 'chat', label: 'Поболтать на перемене' }, { id: 'study', label: 'Позаниматься вместе' }, { id: 'skip', label: 'Предложить прогулять урок' });
      break;
    case 'teacher':
      t.push({ id: 'ask', label: 'Спросить непонятное' }, { id: 'extra', label: 'Попросить дополнительные задания' });
      if (a >= 14) t.push({ id: 'future', label: 'Спросить, куда поступать' });
      break;
    case 'colleague':
      t.push({ id: 'chat', label: 'Пообедать вместе' }, { id: 'learn', label: 'Поучиться у коллеги' }, { id: 'gossip', label: 'Обсудить начальство' });
      break;
    case 'boss':
      t.push({ id: 'raise', label: 'Попросить прибавку' }, { id: 'project', label: 'Взять сложный проект' });
      break;
    case 'friend':
      t.push({ id: 'walk', label: 'Погулять' }, { id: 'heart', label: 'Поговорить о важном' });
      if (st.economy.employment === 'unemployed' || (a >= 16 && st.economy.employment === 'not_working')) t.push({ id: 'job', label: 'Спросить про работу' });
      break;
    case 'stranger':
      t.push({ id: 'hello', label: 'Познакомиться' }, { id: 'smalltalk', label: 'Поговорить о погоде' });
      break;
  }
  return t;
}

/** Поговорить. Возвращает реплику для пузыря. */
export function talk(L: Life, npc: Npc, topicId: string): string {
  const st = L.state; const s = L.sex; const a = st.age;
  const r: Rng = L.fork(`talk:${npc.id}:${topicId}`);
  L.actionsLeft = Math.max(0, L.actionsLeft - 1);
  L.talkedThisYear.add(npc.id);
  const note = (text: string, w: 0 | 1 = 0) => { L.log('social', text, 'fiction', w); return text; };
  const n = npc.name;
  switch (`${npc.id.replace(/\d$/, '')}:${topicId}`) {
    case 'mother:chat': case 'father:chat':
      L.bump('family', 0.05); L.bump('stress', -0.03);
      return r.pick([`${n} слушает внимательно и улыбается.`, `«Я тобой горжусь», — говорит ${n.toLowerCase()}.`, `${n} вспоминает, как сам${npc.id === 'mother' ? 'а' : ''} был${npc.id === 'mother' ? 'а' : ''} в твоём возрасте.`]);
    case 'mother:advice': case 'father:advice': {
      L.bump('confidence', 0.04);
      const ok = r.chance(0.5);
      if (ok && st.inSchool) L.character.plannedSchooling += r.chance(0.3) ? 1 : 0;
      return r.pick(['«Учись — это то, что никто не отнимет».', '«Делай то, что любишь, а деньги придут».', '«Главное — найти надёжную профессию».', '«Не спеши, у тебя всё впереди».']);
    }
    case 'mother:money': case 'father:money': {
      const p = st.economy.percentile;
      if (r.chance(0.2 + 0.6 * p)) { st.economy.savings += 0.1; L.bump('happiness', 0.03); return `${n} даёт немного денег: «Только не трать всё сразу».`; }
      L.bump('family', -0.02);
      return p < 0.3 ? `${n} вздыхает: «Сейчас совсем нет, самим не хватает».` : `«Заработай сам${g(s, '', 'а')} — поймёшь цену деньгам».`;
    }
    case 'mother:help': case 'father:help':
      L.bump('family', 0.08); L.bump('energy', -0.03);
      return note(`${g(s, 'Помог', 'Помогла')} родителям по хозяйству. ${n} очень ${npc.id === 'mother' ? 'рада' : 'рад'}.`);
    case 'mother:argue': case 'father:argue':
      if (r.chance(0.5)) { L.bump('confidence', 0.06); L.bump('family', -0.03); return `Спор вышел горячим, но ${n.toLowerCase()} в итоге признаёт: «Может, ты и прав${g(s, '', 'а')}».`; }
      L.bump('family', -0.08); L.bump('stress', 0.05);
      return note(`Крупная ссора с родителями. Хлопнул${g(s, '', 'а')} дверью.`);
    case 'sib:play': L.bump('family', 0.05); L.bump('happiness', 0.03); return r.pick([`С ${n} весело — как в детстве.`, `${n} смеётся над твоей шуткой.`]);
    case 'sib:secret': L.bump('family', 0.06); return r.chance(0.85) ? `${n} обещает никому не рассказывать — и держит слово.` : (L.bump('family', -0.1), `${n} проболтал${npc.sex === 'M' ? 'ся' : 'ась'} родителям. Обидно!`);
    case 'sib:help': L.bump('family', 0.07); st.economy.savings = Math.max(0, st.economy.savings - 0.2); return `${n} благодарит: «Без тебя бы не справил${npc.sex === 'M' ? 'ся' : 'ась'}».`;
    case 'partner:evening': L.bump('romance', 0.08); L.bump('happiness', 0.04); L.bump('stress', -0.05); return r.pick([`Тёплый вечер с ${n}.`, `${n} готовит ужин, вы долго разговариваете.`, `Прогулка вдвоём, как в первые месяцы.`]);
    case 'partner:future': {
      const p = L.partner()!;
      if (!p.married) {
        if (a >= 18 && st.year - p.since >= 1 && r.chance(0.4)) { p.married = true; p.marriedYear = st.year; L.bump('happiness', 0.1); L.log('social', `Свадьба. ${p.sex === 'M' ? 'Муж' : 'Жена'} — ${p.name}.`, 'statistic', 2); return `${n} соглашается: решено, свадьба!`; }
        return `${n} говорит: «Давай не будем спешить».`;
      }
      if (r.chance(0.5)) { L.wantMoreChildren(1); return `Вы решили: в семье будет ещё один ребёнок.`; }
      return `${n}: «Нам и так хорошо, давай подождём».`;
    }
    case 'partner:complain': L.bump('stress', -0.06); if (r.chance(0.2)) { L.bump('romance', -0.05); return `${n} устал${npc.sex === 'M' ? '' : 'а'} от жалоб. Небольшая ссора.`; } return `${n} обнимает: «Всё наладится».`;
    case 'kid:play': L.bump('family', 0.06); L.bump('happiness', 0.05); return `${n} счастлив${npc.sex === 'M' ? '' : 'а'} провести время с тобой.`;
    case 'kid:homework': L.bump('family', 0.04); return npc.age < 18 ? `Разобрались вместе. ${n} получил${npc.sex === 'M' ? '' : 'а'} пятёрку.` : `${n} кивает: «Спасибо, подумаю».`;
    case 'classmate:chat': L.bump('friends', 0.06); return r.pick([`${n} рассказывает свежие школьные новости.`, `С ${n} легко болтать обо всём.`]);
    case 'classmate:study': L.bump('friends', 0.04); if (r.chance(0.25)) L.character.plannedSchooling += 1; return `Вместе с ${n} задачи решаются быстрее.`;
    case 'classmate:skip':
      L.bump('friends', 0.08);
      if (r.chance(0.3)) { L.bump('family', -0.06); return note(`Прогул раскрыли — родителей вызвали в школу.`); }
      return `Прогуляли урок с ${n}. Никто не заметил.`;
    case 'teacher:ask': L.bump('skills', 0.04); return `${n} терпеливо объясняет ещё раз. Стало понятнее.`;
    case 'teacher:extra': L.bump('skills', 0.06); L.bump('stress', 0.03); if (r.chance(0.3)) { L.character.plannedSchooling += 1; return note(`${n} замечает старание и советует участвовать в олимпиаде.`); } return `${n} даёт стопку задач: «Посмотрим, что получится».`;
    case 'teacher:future': L.bump('confidence', 0.04); if (r.chance(0.3)) L.character.plannedSchooling += 1; return r.pick([`«У тебя хорошая голова — иди дальше учиться».`, `«Подумай о профессии, которая будет нужна людям».`, `«Не бойся пробовать поступить туда, куда хочется».`]);
    case 'colleague:chat': L.bump('friends', 0.05); L.bump('stress', -0.03); return `Обед с ${n}: смеётесь над рабочими историями.`;
    case 'colleague:learn': L.bump('experience', 0.05); if (r.chance(0.15)) { L.shiftEconomy(0.05); } return `${n} показывает пару приёмов, которые сильно упрощают работу.`;
    case 'colleague:gossip': L.bump('stress', -0.02); if (r.chance(0.15)) { L.bump('stress', 0.1); return note('Разговор дошёл до начальства. Неловко.'); } return `${n} понижает голос: «Говорят, скоро будут перемены…»`;
    case 'boss:raise':
      if (r.chance(0.25 + 0.15 * st.stats.experience)) { L.shiftEconomy(0.12); L.bump('confidence', 0.08); return note(`${n} соглашается на прибавку.`, 1); }
      L.bump('stress', 0.06); return `${n}: «Не сейчас. Покажи результат — тогда поговорим».`;
    case 'boss:project':
      L.bump('stress', 0.08); L.bump('energy', -0.05);
      if (r.chance(0.55)) { L.bump('experience', 0.08); L.shiftEconomy(0.08); return note(`Сложный проект удался — ${n} это запомнил${npc.sex === 'M' ? '' : 'а'}.`, 1); }
      return note('Проект провалился. Неприятно, но опыт есть.');
    case 'friend:walk': L.bump('friends', 0.07); L.bump('happiness', 0.04); L.bump('stress', -0.04); return r.pick([`Долгая прогулка с ${n}.`, `${n} зовёт на речку — отличный день.`, `Сидите с ${n} на лавочке до темноты.`]);
    case 'friend:heart': L.bump('friends', 0.06); L.bump('stress', -0.08); return `${n} выслушал${npc.sex === 'M' ? '' : 'а'} и поддержал${npc.sex === 'M' ? '' : 'а'}. Стало легче.`;
    case 'friend:job':
      if (L.findJob(r, false)) { L.log('career', `${n} помог${npc.sex === 'M' ? '' : 'ла'} устроиться: ${st.economy.occupation}.`, 'fiction', 1); return `${n}: «Нам как раз нужен человек!» Новая работа — ${st.economy.occupation}.`; }
      return `${n} обещает поспрашивать знакомых.`;
    case 'stranger:hello':
      if (a >= 16 && !L.partner() && r.chance(0.12)) { L.newPartner(r); return `Разговор затянулся до вечера. Кажется, это начало чего-то важного.`; }
      if (r.chance(0.4)) { L.bump('friends', 0.05); return `${n} оказал${npc.sex === 'M' ? 'ся' : 'ась'} интересным человеком. Обменялись контактами.`; }
      return `${n} вежливо улыбается и уходит.`;
    case 'stranger:smalltalk': L.bump('happiness', 0.01); return r.pick(['«Хорошая сегодня погода, правда?»', '«Говорят, к вечеру будет дождь».', '«Давно здесь не было так тихо».']);
  }
  return `${n} кивает.`;
}

/** Можно ли сейчас поговорить с этим человеком. */
export function canTalk(L: Life, npc: Npc): boolean {
  return L.state.alive && L.actionsLeft > 0 && !L.talkedThisYear.has(npc.id) && L.state.age >= 3;
}

export type { LifeState };
