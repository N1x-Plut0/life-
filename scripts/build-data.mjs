#!/usr/bin/env node
// Сборка игровых данных из открытых датасетов Gapminder (DDF).
// Gapminder агрегирует UN WPP, World Bank, WHO, UNICEF, EM-DAT, ILO, IHME. Поле orig — первоисточник
// по описанию Gapminder (перепроверить при переходе на прямые выгрузки).
// Запуск: npm run data   (скачивает CSV в .cache/raw и пишет public/data/*)
// Сгенерированные файлы коммитятся в репозиторий, поэтому игре интернет не нужен.

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, '.cache', 'raw');
const OUT = path.join(ROOT, 'public', 'data');

const FT = 'https://raw.githubusercontent.com/open-numbers/ddf--gapminder--fasttrack/master';
const SG = 'https://raw.githubusercontent.com/open-numbers/ddf--gapminder--systema_globalis/master';
const ft = (ind) => ({ url: `${FT}/countries_etc_datapoints/ddf--datapoints--${ind}--by--country--time.csv`, dataset: 'gapminder-fasttrack', ind });
const sg = (ind) => ({ url: `${SG}/countries-etc-datapoints/ddf--datapoints--${ind}--by--geo--time.csv`, dataset: 'gapminder-systema-globalis', ind });

const YEAR_MIN = 1950;
const YEAR_MAX = 2100; // прогнозы UN WPP нужны для персонажей, родившихся недавно

// key: имя ряда в игре. src: откуда. orig: первичный источник по документации Gapminder.
// zeroIfMissing: для счётчиков катастроф EM-DAT отсутствие записи означает «событий не зарегистрировано».
const SERIES = {
  pop: { src: ft('pop'), orig: 'UN WPP 2022/2024 через Gapminder (pop v7)' },
  lex: { src: ft('lex'), orig: 'Gapminder lex v14 (IHME + UN WPP)' },
  lexF: { src: sg('life_expectancy_female'), orig: 'UN WPP, ожидаемая продолжительность жизни женщин' },
  lexM: { src: sg('life_expectancy_male'), orig: 'UN WPP, ожидаемая продолжительность жизни мужчин' },
  u5mr: { src: ft('child_mortality_0_5_year_olds_dying_per_1000_born'), orig: 'Gapminder / UN IGME, смертность до 5 лет на 1000' },
  imr: { src: sg('infant_mortality_rate_per_1000_births'), orig: 'World Bank / UN IGME, младенческая смертность на 1000' },
  births: { src: sg('new_births_total_number_estimated'), orig: 'Gapminder / UN WPP, число рождений в год' },
  cbr: { src: sg('crude_birth_rate_births_per_1000_population'), orig: 'UN WPP, общий коэффициент рождаемости' },
  tfr: { src: ft('children_per_woman_total_fertility'), orig: 'UN WPP / Gapminder, детей на женщину' },
  gdp: { src: ft('gdp_pcap'), orig: 'World Bank / Maddison через Gapminder, ВВП на душу, $ 2017 PPP' },
  gini: { src: ft('gini'), orig: 'World Bank PIP / Gapminder, индекс Джини' },
  epov: { src: ft('gm_epov_rate'), orig: 'World Bank PIP / Gapminder, доля в крайней бедности (<$2.15/день)' },
  urban: { src: sg('urban_population_percent_of_total'), orig: 'UN World Urbanization Prospects, % городского населения' },
  net: { src: ft('net_users_prc'), orig: 'ITU, % пользователей интернета' },
  schoolM: { src: sg('mean_years_in_school_men_25_to_34_years'), orig: 'IHME, ср. лет учёбы, мужчины 25–34' },
  schoolF: { src: sg('mean_years_in_school_women_25_to_34_years'), orig: 'IHME, ср. лет учёбы, женщины 25–34' },
  literacy: { src: sg('literacy_rate_adult_total_percent_of_people_ages_15_and_above'), orig: 'UNESCO UIS, грамотность 15+' },
  unemp: { src: sg('aged_15plus_unemployment_rate_percent'), orig: 'ILOSTAT, безработица 15+' },
  marriageF: { src: sg('age_at_1st_marriage_women'), orig: 'UN World Marriage Data, ср. возраст первого брака женщин' },
  murder: { src: sg('murder_per_100000_people'), orig: 'IHME GBD / UNODC, убийства на 100 тыс.' },
  traffic: { src: sg('traffic_deaths_per_100000_people'), orig: 'IHME GBD / WHO, смерти в ДТП на 100 тыс.' },
  suicideM: { src: sg('suicide_men_per_100000_people'), orig: 'WHO GHO, самоубийства мужчин на 100 тыс.' },
  suicideF: { src: sg('suicide_women_per_100000_people'), orig: 'WHO GHO, самоубийства женщин на 100 тыс.' },
  mmr: { src: sg('maternal_mortality_ratio_per_100000_live_births'), orig: 'WHO / UN MMEIG, материнская смертность на 100 тыс. родов' },
  hiv: { src: sg('adults_with_hiv_percent_age_15_49'), orig: 'UNAIDS, % ВИЧ+ 15–49' },
  water: { src: sg('at_least_basic_water_source_overall_access_percent'), orig: 'WHO/UNICEF JMP, доступ к базовой питьевой воде' },
  battle: { src: sg('battle_deaths_per_100_000'), orig: 'UCDP/PRIO, боевые потери на 100 тыс.' },
  quakeAff: { src: sg('earthquake_affected_annual_number'), orig: 'EM-DAT, пострадавшие от землетрясений', zeroIfMissing: true },
  quakeDeaths: { src: sg('earthquake_deaths_annual_number'), orig: 'EM-DAT, погибшие при землетрясениях', zeroIfMissing: true },
  floodAff: { src: sg('flood_affected_annual_number'), orig: 'EM-DAT, пострадавшие от наводнений', zeroIfMissing: true },
  floodDeaths: { src: sg('flood_deaths_annual_number'), orig: 'EM-DAT, погибшие при наводнениях', zeroIfMissing: true },
  stormAff: { src: sg('storm_affected_annual_number'), orig: 'EM-DAT, пострадавшие от штормов/ураганов', zeroIfMissing: true },
  stormDeaths: { src: sg('storm_deaths_annual_number'), orig: 'EM-DAT, погибшие при штормах/ураганах', zeroIfMissing: true },
  droughtAff: { src: sg('drought_affected_annual_number'), orig: 'EM-DAT, пострадавшие от засух', zeroIfMissing: true },
  droughtDeaths: { src: sg('drought_deaths_annual_number'), orig: 'EM-DAT, погибшие от засух', zeroIfMissing: true },
  epidemicDeaths: { src: sg('epidemic_deaths_annual_number'), orig: 'EM-DAT, погибшие от эпидемий', zeroIfMissing: true },
  tsunamiDeaths: { src: sg('tsunami_deaths_annual_number'), orig: 'EM-DAT, погибшие от цунами', zeroIfMissing: true },
};
const DISASTER_LAST_YEAR = 2026;

async function fetchCached(url) {
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, url.split('/').pop());
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  process.stdout.write(`  ↓ ${url.split('/').pop()}\n`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const text = await res.text();
  fs.writeFileSync(file, text);
  return text;
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = lines[0].split(',');
  return lines.slice(1).map((l) => {
    // в DDF-файлах кавычки встречаются только в entity-файлах; простое разбиение с поддержкой "..."
    const out = []; let cur = ''; let q = false;
    for (const ch of l) {
      if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return Object.fromEntries(header.map((h, i) => [h, out[i] ?? '']));
  });
}

const round = (v) => {
  if (v === 0) return 0;
  const d = Math.max(0, 4 - Math.floor(Math.log10(Math.abs(v))) - 1);
  return Number(v.toFixed(Math.min(d, 6)));
};

async function main() {
  console.log('Загрузка справочника стран…');
  const countriesCsv = parseCsv(await fetchCached(`${FT}/ddf--entities--geo--country.csv`));

  const data = {}; // data[key][geo] = Map(year -> value)
  for (const [key, spec] of Object.entries(SERIES)) {
    const rows = parseCsv(await fetchCached(spec.src.url));
    const col = Object.keys(rows[0]).find((c) => c !== 'geo' && c !== 'country' && c !== 'time');
    const geoCol = rows[0].geo !== undefined ? 'geo' : 'country';
    const m = {};
    for (const r of rows) {
      const y = Number(r.time);
      if (y < YEAR_MIN || y > YEAR_MAX || r[col] === '') continue;
      (m[r[geoCol]] ??= new Map()).set(y, Number(r[col]));
    }
    data[key] = m;
    console.log(`  ${key.padEnd(15)} ${Object.keys(m).length} стран`);
  }

  // Страна попадает в игру, если для неё есть население, рождения и ожидаемая продолжительность жизни по полу.
  const countries = countriesCsv
    .filter((c) => data.pop[c.country] && data.lexF[c.country] && data.lexM[c.country] && data.births[c.country] && data.u5mr[c.country])
    .map((c) => ({
      code: c.country,
      iso2: c.iso3166_1_alpha2 || null,
      iso3: c.iso3166_1_alpha3 || null,
      name: c.name,
      region: c.world_6region,
      region4: c.world_4region,
      landlocked: c.landlocked === 'landlocked',
      lat: Number(c.latitude) || 0,
      lon: Number(c.longitude) || 0,
      religion: c.main_religion_2008 || null,
      income: c.income_groups || null,
    }));
  const codes = new Set(countries.map((c) => c.code));
  console.log(`Стран в игре: ${countries.length}`);

  // Рождения: Gapminder даёт число рождений до 2015 г. Для 2016–2026 оцениваем:
  // births(y) = births(2015) * pop(y)/pop(2015) * tfr(y)/tfr(2015). Помечаем как оценку.
  const birthYears = [];
  for (let y = YEAR_MIN; y <= 2026; y++) birthYears.push(y);
  const births = {}; const birthsEstimatedFrom = {};
  for (const c of countries) {
    const b = data.births[c.code];
    const pop = data.pop[c.code];
    const tfr = data.tfr[c.code];
    const lastY = Math.max(...[...b.keys()].filter((y) => y <= 2026));
    births[c.code] = birthYears.map((y) => {
      if (b.has(y)) return Math.round(b.get(y));
      const base = b.get(lastY);
      const pr = pop?.get(y) && pop?.get(lastY) ? pop.get(y) / pop.get(lastY) : 1;
      const tr = tfr?.get(y) && tfr?.get(lastY) ? tfr.get(y) / tfr.get(lastY) : 1;
      return Math.round(base * pr * tr);
    });
    birthsEstimatedFrom[c.code] = lastY + 1;
  }

  // Региональные ряды (взвешенные по населению) — запасной вариант, если у страны нет данных.
  const regional = {};
  const regions = [...new Set(countries.map((c) => c.region))];
  const weightKeys = new Set(['murder', 'traffic', 'suicideM', 'suicideF']);
  for (const key of Object.keys(SERIES)) {
    if (SERIES[key].zeroIfMissing || key === 'pop' || key === 'births') continue;
    regional[key] = {};
    for (const reg of [...regions, 'world']) {
      const pts = [];
      for (let y = YEAR_MIN; y <= YEAR_MAX; y++) {
        let s = 0, w = 0;
        for (const c of countries) {
          if (reg !== 'world' && c.region !== reg) continue;
          const v = data[key][c.code]?.get(y);
          const p = data.pop[c.code]?.get(y);
          if (v === undefined || !p) continue;
          s += v * p; w += p;
        }
        if (w > 0) pts.push([y, round(s / w)]);
      }
      // разрежаем: для ежегодных рядов оставляем каждую 1-ю точку, это всё равно немного
      if (pts.length) regional[key][reg] = pts;
    }
    void weightKeys;
  }

  fs.mkdirSync(path.join(OUT, 'countries'), { recursive: true });
  const sources = Object.fromEntries(Object.entries(SERIES).map(([k, s]) => [k, { dataset: s.src.dataset, indicator: s.src.ind, original: s.orig, url: s.src.url, zeroIfMissing: !!s.zeroIfMissing }]));

  for (const c of countries) {
    const series = {};
    for (const key of Object.keys(SERIES)) {
      if (key === 'births') continue;
      const m = data[key][c.code];
      if (!m) continue;
      let pts = [...m.entries()].sort((a, b) => a[0] - b[0]);
      if (SERIES[key].zeroIfMissing) pts = pts.filter(([y, v]) => v > 0 && y <= DISASTER_LAST_YEAR);
      series[key] = pts.map(([y, v]) => [y, round(v)]);
    }
    fs.writeFileSync(path.join(OUT, 'countries', `${c.code}.json`), JSON.stringify({ code: c.code, series }));
  }

  const world = {
    generatedAt: new Date().toISOString().slice(0, 10),
    note: 'Сгенерировано scripts/build-data.mjs из Gapminder DDF. Ряды хранятся точками [год, значение]; между точками движок интерполирует и помечает качество.',
    yearRange: [YEAR_MIN, YEAR_MAX],
    disasterLastYear: DISASTER_LAST_YEAR,
    sources,
    countries,
    birthYears: [birthYears[0], birthYears[birthYears.length - 1]],
    births,
    birthsEstimatedFrom,
    regional,
  };
  fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(world));
  const size = (f) => (fs.statSync(f).size / 1024).toFixed(0) + ' КБ';
  console.log(`Готово: world.json ${size(path.join(OUT, 'world.json'))}, ${countries.length} файлов стран.`);
  void codes;
}

main().catch((e) => { console.error(e); process.exit(1); });
