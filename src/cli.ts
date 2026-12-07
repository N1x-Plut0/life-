// Консольный запуск: npm run life -- [--seed abc] [--country rus] [--year 1970] [--sex F] [--all] [--stats 1000]
import { loadAll } from './node/load';
import { Life } from './sim/engine';
import { biography } from './sim/biography';
import { randomSeed } from './sim/rng';
import { countryNameRu } from './sim/generator';
import type { Sex } from './sim/types';

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const has = (k: string) => args.includes(`--${k}`);

const { ds, mort } = loadAll();
const gen = { country: arg('country'), year: arg('year') ? Number(arg('year')) : undefined, sex: arg('sex') as Sex | undefined };

if (arg('stats')) {
  const n = Number(arg('stats'));
  const ages: number[] = []; const byCountry = new Map<string, number>(); const causes = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const life = new Life(ds, mort, `stats-${i}`, gen, { autonomous: true });
    life.runToEnd();
    ages.push(life.state.death!.ageExact);
    byCountry.set(life.character.country, (byCountry.get(life.character.country) ?? 0) + 1);
    const g = life.state.death!.causeGroup; causes.set(g, (causes.get(g) ?? 0) + 1);
  }
  const mean = ages.reduce((a, b) => a + b, 0) / n;
  console.log(`Жизней: ${n}. Средняя продолжительность: ${mean.toFixed(1)} лет. Умерли до 5 лет: ${(ages.filter((a) => a < 5).length / n * 100).toFixed(1)}%.`);
  console.log('Страны рождения (топ-10):', [...byCountry].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c, k]) => `${countryNameRu(ds, c)} ${(k / n * 100).toFixed(1)}%`).join(', '));
  console.log('Причины смерти:', [...causes].sort((a, b) => b[1] - a[1]).map(([c, k]) => `${c} ${(k / n * 100).toFixed(1)}%`).join(', '));
  process.exit(0);
}

const seed = arg('seed') ?? randomSeed();
const life = new Life(ds, mort, seed, gen, { autonomous: true });
life.runToEnd();
const showAll = has('all');
console.log(`\n=== ${life.character.name} · seed ${seed} ===\n`);
for (const e of life.state.events) {
  if (!showAll && e.weight === 0) continue;
  const mark = { history: 'ист', statistic: 'стат', estimate: 'оцен', fiction: 'вымс' }[e.origin];
  console.log(`${e.year} (${String(e.age).padStart(2)}) [${mark}] ${e.text}`);
}
const bio = biography(life);
console.log(`\n--- Биография: ${bio.title}, ${bio.dates} ---\n`);
for (const p of bio.paragraphs) console.log(p + '\n');
