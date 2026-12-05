// Справочные факты о странах, которых нет в числовых рядах Gapminder:
// основной язык, исторические государства (СССР, ГДР…), соотношение полов при рождении.

/** Основной язык (ISO 639-1). Для многоязычных стран — самый распространённый как родной. Качество: estimate. */
export const LANGUAGE: Record<string, string> = {
  rus: 'ru', ukr: 'uk', blr: 'be', kaz: 'kk', uzb: 'uz', tkm: 'tk', kgz: 'ky', tjk: 'tg', geo: 'ka', arm: 'hy', aze: 'az', mda: 'ro',
  est: 'et', lva: 'lv', ltu: 'lt', pol: 'pl', cze: 'cs', svk: 'sk', hun: 'hu', rou: 'ro', bgr: 'bg', srb: 'sr', hrv: 'hr', bih: 'bs',
  svn: 'sl', mkd: 'mk', mne: 'sr', alb: 'sq', grc: 'el', cyp: 'el', tur: 'tr',
  deu: 'de', aut: 'de', che: 'de', fra: 'fr', bel: 'nl', nld: 'nl', lux: 'lb', ita: 'it', esp: 'es', prt: 'pt', mlt: 'mt', irl: 'en', gbr: 'en',
  swe: 'sv', nor: 'no', dnk: 'da', fin: 'fi', isl: 'is',
  usa: 'en', can: 'en', aus: 'en', nzl: 'en', jam: 'en', mex: 'es', gtm: 'es', hnd: 'es', slv: 'es', nic: 'es', cri: 'es', pan: 'es', cub: 'es', dom: 'es',
  hti: 'ht', col: 'es', ven: 'es', ecu: 'es', per: 'es', bol: 'es', chl: 'es', arg: 'es', ury: 'es', pry: 'gn', bra: 'pt',
  chn: 'zh', jpn: 'ja', kor: 'ko', prk: 'ko', mng: 'mn', vnm: 'vi', tha: 'th', khm: 'km', lao: 'lo', mmr: 'my', mys: 'ms', idn: 'id', phl: 'tl', sgp: 'en',
  ind: 'hi', pak: 'pa', bgd: 'bn', npl: 'ne', lka: 'si', afg: 'ps', irn: 'fa', irq: 'ar', syr: 'ar', jor: 'ar', lbn: 'ar', isr: 'he', pse: 'ar',
  sau: 'ar', yem: 'ar', omn: 'ar', are: 'ar', qat: 'ar', kwt: 'ar', bhr: 'ar', egy: 'ar', lby: 'ar', tun: 'ar', dza: 'ar', mar: 'ar', sdn: 'ar',
  nga: 'ha', gha: 'ak', civ: 'fr', sen: 'wo', mli: 'bm', bfa: 'fr', ner: 'ha', gin: 'ff', ben: 'fr', tgo: 'ee', sle: 'en', lbr: 'en', cmr: 'fr', tcd: 'ar',
  eth: 'am', eri: 'ti', som: 'so', ken: 'sw', tza: 'sw', uga: 'lg', rwa: 'rw', bdi: 'rn', cod: 'ln', cog: 'fr', ago: 'pt', moz: 'pt',
  zaf: 'zu', zwe: 'sn', zmb: 'bem', mwi: 'ny', mdg: 'mg', nam: 'en', bwa: 'tn', lso: 'st', swz: 'ss', ssd: 'en',
};

/** Резервный язык по региону Gapminder world_6region. */
export const REGION_LANGUAGE: Record<string, string> = {
  europe_central_asia: 'en', america: 'es', east_asia_pacific: 'en', middle_east_north_africa: 'ar', south_asia: 'hi', sub_saharan_africa: 'fr',
};

/**
 * Исторические государства. Числовые данные Gapminder даны в современных границах,
 * а название государства на момент события берём отсюда (качество: history).
 */
export interface HistoricalState { codes: string[]; from: number; to: number; name: string; /** Название республики/части. */ part?: Record<string, string> }

export const HISTORICAL_STATES: HistoricalState[] = [
  {
    codes: ['rus', 'ukr', 'blr', 'mda', 'est', 'lva', 'ltu', 'geo', 'arm', 'aze', 'kaz', 'uzb', 'tkm', 'kgz', 'tjk'],
    from: 1950, to: 1991, name: 'СССР',
    part: {
      rus: 'РСФСР', ukr: 'Украинская ССР', blr: 'Белорусская ССР', mda: 'Молдавская ССР', est: 'Эстонская ССР', lva: 'Латвийская ССР',
      ltu: 'Литовская ССР', geo: 'Грузинская ССР', arm: 'Армянская ССР', aze: 'Азербайджанская ССР', kaz: 'Казахская ССР',
      uzb: 'Узбекская ССР', tkm: 'Туркменская ССР', kgz: 'Киргизская ССР', tjk: 'Таджикская ССР',
    },
  },
  { codes: ['svn', 'hrv', 'bih', 'srb', 'mne', 'mkd'], from: 1950, to: 1991, name: 'Югославия' },
  { codes: ['srb', 'mne'], from: 1992, to: 2002, name: 'Союзная Республика Югославия' },
  { codes: ['srb', 'mne'], from: 2003, to: 2005, name: 'Сербия и Черногория' },
  { codes: ['cze', 'svk'], from: 1950, to: 1992, name: 'Чехословакия' },
  { codes: ['bgd'], from: 1950, to: 1970, name: 'Пакистан (Восточный Пакистан)' },
  { codes: ['zwe'], from: 1950, to: 1964, name: 'Южная Родезия' },
  { codes: ['zwe'], from: 1965, to: 1979, name: 'Родезия' },
  { codes: ['cod'], from: 1971, to: 1996, name: 'Заир' },
  { codes: ['mmr'], from: 1950, to: 1988, name: 'Бирма' },
  { codes: ['lka'], from: 1950, to: 1971, name: 'Цейлон' },
  { codes: ['khm'], from: 1975, to: 1978, name: 'Демократическая Кампучия' },
  { codes: ['bfa'], from: 1960, to: 1983, name: 'Верхняя Вольта' },
  { codes: ['ben'], from: 1960, to: 1974, name: 'Дагомея' },
];

/** Германия 1950–1990: ГДР или ФРГ. Доля населения ГДР ≈ 27% в 1950 → 21% в 1989 (оценка по переписям). */
export function germanState(year: number, r: number): string {
  if (year > 1990) return 'Германия';
  const gdrShare = 0.27 - ((Math.min(year, 1989) - 1950) / 39) * 0.06;
  return r < gdrShare ? 'ГДР' : 'ФРГ';
}

/**
 * Соотношение полов при рождении (мальчиков на 1 девочку). Биологическая норма ≈ 1.05.
 * Отклонения — оценки по UN WPP для стран с известным перекосом. Качество: estimate.
 */
export const SEX_RATIO_AT_BIRTH: Record<string, [number, number][]> = {
  chn: [[1950, 1.06], [1982, 1.08], [1990, 1.11], [2005, 1.18], [2015, 1.15], [2023, 1.11]],
  ind: [[1950, 1.06], [1980, 1.07], [2000, 1.10], [2010, 1.11], [2023, 1.08]],
  kor: [[1950, 1.06], [1985, 1.10], [1990, 1.15], [2000, 1.10], [2010, 1.07], [2023, 1.05]],
  vnm: [[1950, 1.06], [2000, 1.07], [2010, 1.11], [2023, 1.12]],
  aze: [[1950, 1.06], [1991, 1.06], [2000, 1.15], [2023, 1.12]],
  arm: [[1950, 1.06], [1991, 1.06], [2000, 1.17], [2023, 1.10]],
  geo: [[1950, 1.06], [1991, 1.06], [2000, 1.12], [2023, 1.07]],
  pak: [[1950, 1.07], [2023, 1.09]],
};
export const DEFAULT_SRB = 1.05;
