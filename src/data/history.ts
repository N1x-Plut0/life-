// База исторических событий 1950–2026.
// Только реальные события с проверяемыми датами и странами (энциклопедические факты).
// Поля exposure и effects — ИГРОВЫЕ ОЦЕНКИ (estimate) того, насколько событие касается
// отдельного человека. Смертность от войн, голода и эпидемий уже входит в таблицы
// смертности UN WPP, поэтому события НЕ добавляют риск смерти (нет двойного счёта).

export type HistoryCategory = 'war' | 'politics' | 'economy' | 'famine' | 'health' | 'technology' | 'science' | 'society' | 'law' | 'disaster';

export interface HistoryEvent {
  id: string;
  name: string;
  start: number;
  end: number;
  /** Коды стран Gapminder или '*' для всего мира. */
  countries: string[] | '*';
  category: HistoryCategory;
  severity: 1 | 2 | 3 | 4 | 5;
  /** context — влияет на мир, direct — может напрямую коснуться жизни. */
  scope: 'direct' | 'context';
  /** Вероятность за год, что событие лично затронет жителя затронутой страны (оценка). */
  exposure?: number;
  /** Влияние на персонажа при прямом воздействии (оценка). */
  effects?: { stress?: number; happiness?: number; health?: number; income?: number; migrateChance?: number };
  /** Экономические и социальные последствия — для журнала и итоговой биографии. */
  consequences?: string;
  /** Минимальный возраст, с которого событие осознаётся (по умолчанию 6). */
  minAge?: number;
}

const USSR = ['rus', 'ukr', 'blr', 'mda', 'est', 'lva', 'ltu', 'geo', 'arm', 'aze', 'kaz', 'uzb', 'tkm', 'kgz', 'tjk'];
const EURO12 = ['aut', 'bel', 'fin', 'fra', 'deu', 'irl', 'ita', 'lux', 'nld', 'prt', 'esp', 'grc'];

export const HISTORY: HistoryEvent[] = [
  // ——— Мировой контекст: наука, медицина, технологии ———
  { id: 'polio-vaccine', name: 'Вакцина Солка против полиомиелита', start: 1955, end: 1955, countries: '*', category: 'health', severity: 2, scope: 'context', consequences: 'Массовая вакцинация резко снизила заболеваемость полиомиелитом.' },
  { id: 'sputnik', name: 'Запуск первого искусственного спутника Земли (СССР)', start: 1957, end: 1957, countries: '*', category: 'science', severity: 2, scope: 'context' },
  { id: 'gagarin', name: 'Полёт Юрия Гагарина — первый человек в космосе', start: 1961, end: 1961, countries: '*', category: 'science', severity: 2, scope: 'context' },
  { id: 'apollo11', name: 'Высадка «Аполлона-11» на Луну', start: 1969, end: 1969, countries: '*', category: 'science', severity: 2, scope: 'context' },
  { id: 'oil-1973', name: 'Нефтяной кризис', start: 1973, end: 1974, countries: '*', category: 'economy', severity: 3, scope: 'context', consequences: 'Резкий рост цен на нефть, инфляция и спад во многих странах-импортёрах.' },
  { id: 'ivf', name: 'Рождение первого ребёнка после ЭКО (Великобритания)', start: 1978, end: 1978, countries: '*', category: 'health', severity: 1, scope: 'context' },
  { id: 'oil-1979', name: 'Второй нефтяной шок', start: 1979, end: 1980, countries: '*', category: 'economy', severity: 2, scope: 'context' },
  { id: 'smallpox', name: 'ВОЗ объявила об искоренении натуральной оспы', start: 1980, end: 1980, countries: '*', category: 'health', severity: 2, scope: 'context' },
  { id: 'aids-identified', name: 'Описаны первые случаи СПИДа', start: 1981, end: 1981, countries: '*', category: 'health', severity: 2, scope: 'context' },
  { id: 'ibm-pc', name: 'Появление массового персонального компьютера IBM PC', start: 1981, end: 1981, countries: '*', category: 'technology', severity: 1, scope: 'context' },
  { id: 'chernobyl', name: 'Авария на Чернобыльской АЭС', start: 1986, end: 1986, countries: ['ukr', 'blr', 'rus'], category: 'disaster', severity: 4, scope: 'direct', exposure: 0.03, effects: { stress: 0.15, health: -0.05 }, consequences: 'Радиоактивное загрязнение территорий Украины, Белоруссии и России, эвакуация зоны отчуждения.' },
  { id: 'www', name: 'Всемирная паутина становится общедоступной', start: 1991, end: 1991, countries: '*', category: 'technology', severity: 2, scope: 'context' },
  { id: 'haart', name: 'Появление комбинированной антиретровирусной терапии ВИЧ', start: 1996, end: 1996, countries: '*', category: 'health', severity: 2, scope: 'context' },
  { id: 'iphone', name: 'Начало эпохи смартфонов (iPhone)', start: 2007, end: 2007, countries: '*', category: 'technology', severity: 1, scope: 'context' },
  { id: 'gfc', name: 'Мировой финансовый кризис', start: 2008, end: 2009, countries: '*', category: 'economy', severity: 3, scope: 'direct', exposure: 0.08, effects: { stress: 0.15, income: -0.12 }, consequences: 'Банковский кризис, рост безработицы и падение доходов во многих странах.' },
  { id: 'covid', name: 'Пандемия COVID-19', start: 2020, end: 2022, countries: '*', category: 'health', severity: 4, scope: 'direct', exposure: 0.35, effects: { stress: 0.15, happiness: -0.06, income: -0.05 }, consequences: 'Локдауны, закрытие школ, удалённая работа; избыточная смертность во всех регионах.', minAge: 3 },
  { id: 'covid-vaccine', name: 'Первые вакцины против COVID-19', start: 2020, end: 2020, countries: '*', category: 'health', severity: 2, scope: 'context' },
  { id: 'chatgpt', name: 'Генеративный ИИ выходит в массы (ChatGPT)', start: 2022, end: 2022, countries: '*', category: 'technology', severity: 1, scope: 'context' },

  // ——— Войны и конфликты ———
  { id: 'korean-war', name: 'Корейская война', start: 1950, end: 1953, countries: ['kor', 'prk'], category: 'war', severity: 5, scope: 'direct', exposure: 0.45, effects: { stress: 0.35, happiness: -0.2, health: -0.05, income: -0.3, migrateChance: 0.05 }, minAge: 0 },
  { id: 'algerian-war', name: 'Война за независимость Алжира', start: 1954, end: 1962, countries: ['dza'], category: 'war', severity: 5, scope: 'direct', exposure: 0.3, effects: { stress: 0.3, happiness: -0.15, income: -0.15 }, minAge: 0 },
  { id: 'vietnam-war', name: 'Вьетнамская война', start: 1955, end: 1975, countries: ['vnm'], category: 'war', severity: 5, scope: 'direct', exposure: 0.25, effects: { stress: 0.3, happiness: -0.15, health: -0.03, income: -0.15 }, minAge: 0 },
  { id: 'vietnam-war-laos', name: 'Гражданская война в Лаосе', start: 1959, end: 1975, countries: ['lao'], category: 'war', severity: 4, scope: 'direct', exposure: 0.15, effects: { stress: 0.25, income: -0.1 }, minAge: 0 },
  { id: 'vietnam-war-usa', name: 'Участие США во Вьетнамской войне, призыв', start: 1964, end: 1973, countries: ['usa'], category: 'war', severity: 3, scope: 'context', consequences: 'Призыв молодых мужчин, массовое антивоенное движение.' },
  { id: 'great-chinese-famine', name: 'Великий китайский голод', start: 1959, end: 1961, countries: ['chn'], category: 'famine', severity: 5, scope: 'direct', exposure: 0.6, effects: { stress: 0.35, health: -0.1, happiness: -0.2, income: -0.3 }, minAge: 0, consequences: 'Последствия политики «Большого скачка»; одна из крупнейших гуманитарных катастроф XX века.' },
  { id: 'cultural-revolution', name: 'Культурная революция', start: 1966, end: 1976, countries: ['chn'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.15, effects: { stress: 0.25, happiness: -0.1, income: -0.05 }, consequences: 'Закрытие вузов, отправка молодёжи в деревню, политические репрессии.' },
  { id: 'indo-pak-1965', name: 'Индо-пакистанская война', start: 1965, end: 1965, countries: ['ind', 'pak'], category: 'war', severity: 3, scope: 'context' },
  { id: 'bangladesh-1971', name: 'Война за независимость Бангладеш', start: 1971, end: 1971, countries: ['bgd'], category: 'war', severity: 5, scope: 'direct', exposure: 0.5, effects: { stress: 0.4, happiness: -0.2, income: -0.25, migrateChance: 0.05 }, minAge: 0 },
  { id: 'bangladesh-famine', name: 'Голод в Бангладеш', start: 1974, end: 1974, countries: ['bgd'], category: 'famine', severity: 4, scope: 'direct', exposure: 0.3, effects: { stress: 0.3, health: -0.08, income: -0.2 }, minAge: 0 },
  { id: 'biafra', name: 'Гражданская война в Нигерии (Биафра)', start: 1967, end: 1970, countries: ['nga'], category: 'war', severity: 5, scope: 'direct', exposure: 0.2, effects: { stress: 0.35, health: -0.06, income: -0.2 }, minAge: 0 },
  { id: 'khmer-rouge', name: 'Режим красных кхмеров', start: 1975, end: 1979, countries: ['khm'], category: 'war', severity: 5, scope: 'direct', exposure: 0.85, effects: { stress: 0.5, happiness: -0.3, health: -0.15, income: -0.5 }, minAge: 0, consequences: 'Принудительное выселение городов, массовые убийства и голод.' },
  { id: 'soviet-afghan', name: 'Советско-афганская война', start: 1979, end: 1989, countries: ['afg'], category: 'war', severity: 5, scope: 'direct', exposure: 0.35, effects: { stress: 0.35, happiness: -0.2, income: -0.2, migrateChance: 0.08 }, minAge: 0 },
  { id: 'soviet-afghan-ussr', name: 'Война в Афганистане (ввод советских войск)', start: 1979, end: 1989, countries: USSR, category: 'war', severity: 2, scope: 'context', consequences: 'Призыв молодых мужчин в Ограниченный контингент.' },
  { id: 'iran-iraq', name: 'Ирано-иракская война', start: 1980, end: 1988, countries: ['irn', 'irq'], category: 'war', severity: 5, scope: 'direct', exposure: 0.2, effects: { stress: 0.3, happiness: -0.15, income: -0.15 } },
  { id: 'lebanon-civil-war', name: 'Гражданская война в Ливане', start: 1975, end: 1990, countries: ['lbn'], category: 'war', severity: 5, scope: 'direct', exposure: 0.3, effects: { stress: 0.35, income: -0.2, migrateChance: 0.05 }, minAge: 0 },
  { id: 'ethiopia-famine', name: 'Голод в Эфиопии', start: 1983, end: 1985, countries: ['eth'], category: 'famine', severity: 5, scope: 'direct', exposure: 0.35, effects: { stress: 0.35, health: -0.1, income: -0.3 }, minAge: 0 },
  { id: 'red-terror', name: '«Красный террор» режима Дерг', start: 1977, end: 1978, countries: ['eth'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.1, effects: { stress: 0.3 } },
  { id: 'mozambique-civil-war', name: 'Гражданская война в Мозамбике', start: 1977, end: 1992, countries: ['moz'], category: 'war', severity: 5, scope: 'direct', exposure: 0.25, effects: { stress: 0.3, income: -0.2, migrateChance: 0.04 }, minAge: 0 },
  { id: 'angola-civil-war', name: 'Гражданская война в Анголе', start: 1975, end: 2002, countries: ['ago'], category: 'war', severity: 5, scope: 'direct', exposure: 0.2, effects: { stress: 0.3, income: -0.2 }, minAge: 0 },
  { id: 'guatemala-civil-war', name: 'Гражданская война в Гватемале', start: 1960, end: 1996, countries: ['gtm'], category: 'war', severity: 4, scope: 'direct', exposure: 0.06, effects: { stress: 0.25, income: -0.1 } },
  { id: 'el-salvador-civil-war', name: 'Гражданская война в Сальвадоре', start: 1979, end: 1992, countries: ['slv'], category: 'war', severity: 4, scope: 'direct', exposure: 0.15, effects: { stress: 0.3, income: -0.15, migrateChance: 0.05 } },
  { id: 'colombia-conflict', name: 'Вооружённый конфликт в Колумбии', start: 1964, end: 2016, countries: ['col'], category: 'war', severity: 3, scope: 'direct', exposure: 0.03, effects: { stress: 0.25, income: -0.1 } },
  { id: 'sri-lanka-civil-war', name: 'Гражданская война в Шри-Ланке', start: 1983, end: 2009, countries: ['lka'], category: 'war', severity: 4, scope: 'direct', exposure: 0.05, effects: { stress: 0.25, income: -0.1 } },
  { id: 'gulf-war', name: 'Война в Персидском заливе', start: 1990, end: 1991, countries: ['kwt', 'irq'], category: 'war', severity: 4, scope: 'direct', exposure: 0.4, effects: { stress: 0.3, income: -0.2 } },
  { id: 'rwanda-genocide', name: 'Геноцид в Руанде', start: 1994, end: 1994, countries: ['rwa'], category: 'war', severity: 5, scope: 'direct', exposure: 0.8, effects: { stress: 0.5, happiness: -0.3, income: -0.3, migrateChance: 0.1 }, minAge: 0 },
  { id: 'yugoslav-wars', name: 'Войны на территории бывшей Югославии', start: 1991, end: 1995, countries: ['hrv', 'bih'], category: 'war', severity: 5, scope: 'direct', exposure: 0.45, effects: { stress: 0.4, happiness: -0.2, income: -0.3, migrateChance: 0.08 }, minAge: 0 },
  { id: 'kosovo-war', name: 'Косовская война и бомбардировки НАТО', start: 1998, end: 1999, countries: ['srb'], category: 'war', severity: 4, scope: 'direct', exposure: 0.2, effects: { stress: 0.3, income: -0.15 } },
  { id: 'chechen-wars', name: 'Чеченские войны', start: 1994, end: 2009, countries: ['rus'], category: 'war', severity: 3, scope: 'direct', exposure: 0.004, effects: { stress: 0.3, income: -0.1 }, consequences: 'Две войны (1994–1996 и 1999–2009) в Чечне, теракты в городах России.' },
  { id: 'sierra-leone-civil-war', name: 'Гражданская война в Сьерра-Леоне', start: 1991, end: 2002, countries: ['sle'], category: 'war', severity: 5, scope: 'direct', exposure: 0.3, effects: { stress: 0.4, income: -0.25, migrateChance: 0.05 }, minAge: 0 },
  { id: 'liberia-civil-wars', name: 'Гражданские войны в Либерии', start: 1989, end: 2003, countries: ['lbr'], category: 'war', severity: 5, scope: 'direct', exposure: 0.3, effects: { stress: 0.4, income: -0.25, migrateChance: 0.05 }, minAge: 0 },
  { id: 'second-congo-war', name: 'Вторая конголезская война', start: 1998, end: 2003, countries: ['cod'], category: 'war', severity: 5, scope: 'direct', exposure: 0.25, effects: { stress: 0.4, health: -0.05, income: -0.25 }, minAge: 0 },
  { id: 'sudan-civil-war-2', name: 'Вторая гражданская война в Судане', start: 1983, end: 2005, countries: ['sdn', 'ssd'], category: 'war', severity: 5, scope: 'direct', exposure: 0.2, effects: { stress: 0.35, income: -0.2 }, minAge: 0 },
  { id: 'darfur', name: 'Конфликт в Дарфуре', start: 2003, end: 2020, countries: ['sdn'], category: 'war', severity: 4, scope: 'direct', exposure: 0.05, effects: { stress: 0.35, income: -0.2 } },
  { id: 'south-sudan-civil-war', name: 'Гражданская война в Южном Судане', start: 2013, end: 2020, countries: ['ssd'], category: 'war', severity: 5, scope: 'direct', exposure: 0.3, effects: { stress: 0.4, income: -0.25, migrateChance: 0.08 }, minAge: 0 },
  { id: 'sudan-war-2023', name: 'Война в Судане', start: 2023, end: 2026, countries: ['sdn'], category: 'war', severity: 5, scope: 'direct', exposure: 0.4, effects: { stress: 0.45, income: -0.3, migrateChance: 0.1 }, minAge: 0 },
  { id: 'somalia-civil-war', name: 'Гражданская война в Сомали', start: 1991, end: 2026, countries: ['som'], category: 'war', severity: 4, scope: 'direct', exposure: 0.1, effects: { stress: 0.35, income: -0.2 }, minAge: 0 },
  { id: 'afghan-war-2001', name: 'Война в Афганистане', start: 2001, end: 2021, countries: ['afg'], category: 'war', severity: 4, scope: 'direct', exposure: 0.12, effects: { stress: 0.35, income: -0.15 }, minAge: 0 },
  { id: 'iraq-war', name: 'Иракская война', start: 2003, end: 2011, countries: ['irq'], category: 'war', severity: 5, scope: 'direct', exposure: 0.25, effects: { stress: 0.4, income: -0.2, migrateChance: 0.04 }, minAge: 0 },
  { id: 'isis-iraq', name: 'Война с «Исламским государством»', start: 2014, end: 2017, countries: ['irq', 'syr'], category: 'war', severity: 5, scope: 'direct', exposure: 0.2, effects: { stress: 0.4, income: -0.2, migrateChance: 0.05 }, minAge: 0 },
  { id: 'syrian-civil-war', name: 'Гражданская война в Сирии', start: 2011, end: 2024, countries: ['syr'], category: 'war', severity: 5, scope: 'direct', exposure: 0.4, effects: { stress: 0.45, happiness: -0.25, income: -0.35, migrateChance: 0.12 }, minAge: 0, consequences: 'Миллионы беженцев и внутренне перемещённых.' },
  { id: 'yemen-civil-war', name: 'Гражданская война в Йемене', start: 2014, end: 2026, countries: ['yem'], category: 'war', severity: 5, scope: 'direct', exposure: 0.35, effects: { stress: 0.45, health: -0.06, income: -0.3 }, minAge: 0 },
  { id: 'libya-civil-war', name: 'Гражданские войны в Ливии', start: 2011, end: 2020, countries: ['lby'], category: 'war', severity: 4, scope: 'direct', exposure: 0.2, effects: { stress: 0.35, income: -0.2 } },
  { id: 'donbas-2014', name: 'Аннексия Крыма Россией и война на Донбассе', start: 2014, end: 2021, countries: ['ukr'], category: 'war', severity: 4, scope: 'direct', exposure: 0.04, effects: { stress: 0.3, income: -0.15, migrateChance: 0.05 } },
  { id: 'ukraine-2022', name: 'Полномасштабное вторжение России в Украину', start: 2022, end: 2026, countries: ['ukr'], category: 'war', severity: 5, scope: 'direct', exposure: 0.45, effects: { stress: 0.45, happiness: -0.25, income: -0.25, migrateChance: 0.08 }, minAge: 0, consequences: 'Миллионы беженцев, разрушение городов и инфраструктуры.' },
  { id: 'russia-2022', name: 'Война с Украиной, санкции и мобилизация', start: 2022, end: 2026, countries: ['rus'], category: 'war', severity: 3, scope: 'direct', exposure: 0.06, effects: { stress: 0.25, income: -0.05, migrateChance: 0.03 }, consequences: 'Санкции, частичная мобилизация осенью 2022 года, эмиграция части населения.' },
  { id: 'tigray-war', name: 'Война в Тыграе', start: 2020, end: 2022, countries: ['eth'], category: 'war', severity: 5, scope: 'direct', exposure: 0.06, effects: { stress: 0.4, income: -0.2 } },
  { id: 'myanmar-civil-war', name: 'Гражданская война в Мьянме после переворота', start: 2021, end: 2026, countries: ['mmr'], category: 'war', severity: 4, scope: 'direct', exposure: 0.15, effects: { stress: 0.35, income: -0.2 } },
  { id: 'gaza-war', name: 'Война в Газе', start: 2023, end: 2025, countries: ['pse'], category: 'war', severity: 5, scope: 'direct', exposure: 0.6, effects: { stress: 0.5, happiness: -0.3, health: -0.1, income: -0.4 }, minAge: 0 },
  { id: 'israel-oct7', name: 'Нападение ХАМАС 7 октября и война в Газе', start: 2023, end: 2025, countries: ['isr'], category: 'war', severity: 4, scope: 'direct', exposure: 0.15, effects: { stress: 0.35 } },
  { id: 'ebola-west-africa', name: 'Эпидемия Эболы в Западной Африке', start: 2014, end: 2016, countries: ['gin', 'lbr', 'sle'], category: 'health', severity: 4, scope: 'direct', exposure: 0.1, effects: { stress: 0.3, income: -0.1 } },

  // ——— Политические переходы и кризисы ———
  { id: 'cuban-revolution', name: 'Кубинская революция', start: 1959, end: 1959, countries: ['cub'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.3, effects: { stress: 0.15, migrateChance: 0.02 } },
  { id: 'indonesia-1965', name: 'Массовые убийства в Индонезии', start: 1965, end: 1966, countries: ['idn'], category: 'politics', severity: 5, scope: 'direct', exposure: 0.05, effects: { stress: 0.35 } },
  { id: 'brazil-dictatorship', name: 'Военная диктатура в Бразилии', start: 1964, end: 1985, countries: ['bra'], category: 'politics', severity: 3, scope: 'context' },
  { id: 'greek-junta', name: 'Режим «чёрных полковников»', start: 1967, end: 1974, countries: ['grc'], category: 'politics', severity: 3, scope: 'context' },
  { id: 'chile-coup', name: 'Военный переворот и диктатура Пиночета', start: 1973, end: 1990, countries: ['chl'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.03, effects: { stress: 0.3 } },
  { id: 'carnation-revolution', name: 'Революция гвоздик', start: 1974, end: 1974, countries: ['prt'], category: 'politics', severity: 3, scope: 'context' },
  { id: 'spain-transition', name: 'Смерть Франко и переход к демократии', start: 1975, end: 1978, countries: ['esp'], category: 'politics', severity: 3, scope: 'context' },
  { id: 'india-emergency', name: 'Чрезвычайное положение в Индии', start: 1975, end: 1977, countries: ['ind'], category: 'politics', severity: 3, scope: 'context' },
  { id: 'argentina-junta', name: 'Военная диктатура в Аргентине («грязная война»)', start: 1976, end: 1983, countries: ['arg'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.01, effects: { stress: 0.3 } },
  { id: 'iranian-revolution', name: 'Исламская революция в Иране', start: 1979, end: 1979, countries: ['irn'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.4, effects: { stress: 0.2, migrateChance: 0.02 } },
  { id: 'china-reform', name: 'Политика реформ и открытости', start: 1978, end: 1978, countries: ['chn'], category: 'economy', severity: 4, scope: 'context', consequences: 'Начало быстрого экономического роста и урбанизации.' },
  { id: 'one-child', name: 'Политика «одна семья — один ребёнок»', start: 1980, end: 2015, countries: ['chn'], category: 'law', severity: 4, scope: 'context' },
  { id: 'korea-democratization', name: 'Демократизация Южной Кореи', start: 1987, end: 1987, countries: ['kor'], category: 'politics', severity: 3, scope: 'context' },
  { id: 'fall-berlin-wall', name: 'Падение Берлинской стены и объединение Германии', start: 1989, end: 1990, countries: ['deu'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.5, effects: { stress: 0.1, happiness: 0.05 } },
  { id: 'revolutions-1989', name: 'Революции 1989 года в Восточной Европе', start: 1989, end: 1989, countries: ['pol', 'hun', 'cze', 'svk', 'rou', 'bgr'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.5, effects: { stress: 0.1 } },
  { id: 'post-communist-transition', name: 'Переход к рыночной экономике', start: 1990, end: 1993, countries: ['pol', 'hun', 'cze', 'svk', 'rou', 'bgr', 'alb'], category: 'economy', severity: 3, scope: 'direct', exposure: 0.3, effects: { stress: 0.2, income: -0.12 } },
  { id: 'ussr-collapse', name: 'Распад СССР', start: 1991, end: 1991, countries: USSR, category: 'politics', severity: 5, scope: 'direct', exposure: 0.9, effects: { stress: 0.25, happiness: -0.05 }, consequences: 'Возникновение 15 независимых государств.' },
  { id: 'post-soviet-crisis', name: 'Экономический кризис 1990-х', start: 1992, end: 1998, countries: USSR, category: 'economy', severity: 4, scope: 'direct', exposure: 0.35, effects: { stress: 0.25, happiness: -0.1, income: -0.2 }, consequences: 'Гиперинфляция, задержки зарплат, обесценивание сбережений, рост смертности.' },
  { id: 'russia-default-1998', name: 'Дефолт 1998 года', start: 1998, end: 1998, countries: ['rus'], category: 'economy', severity: 3, scope: 'direct', exposure: 0.5, effects: { stress: 0.2, income: -0.15 } },
  { id: 'apartheid-end', name: 'Конец апартеида, первые всеобщие выборы', start: 1994, end: 1994, countries: ['zaf'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.6, effects: { happiness: 0.08 } },
  { id: 'apartheid', name: 'Система апартеида', start: 1950, end: 1993, countries: ['zaf'], category: 'law', severity: 4, scope: 'context' },
  { id: 'india-liberalization', name: 'Экономическая либерализация в Индии', start: 1991, end: 1991, countries: ['ind'], category: 'economy', severity: 3, scope: 'context' },
  { id: 'japan-bubble', name: 'Крах «экономики пузыря», «потерянное десятилетие»', start: 1991, end: 2001, countries: ['jpn'], category: 'economy', severity: 3, scope: 'direct', exposure: 0.05, effects: { stress: 0.15, income: -0.08 } },
  { id: 'asian-crisis', name: 'Азиатский финансовый кризис', start: 1997, end: 1998, countries: ['idn', 'tha', 'kor', 'mys', 'phl'], category: 'economy', severity: 4, scope: 'direct', exposure: 0.3, effects: { stress: 0.2, income: -0.2 } },
  { id: 'argentina-2001', name: 'Экономический кризис в Аргентине', start: 2001, end: 2002, countries: ['arg'], category: 'economy', severity: 4, scope: 'direct', exposure: 0.5, effects: { stress: 0.25, income: -0.25 } },
  { id: 'euro', name: 'Введение наличного евро', start: 2002, end: 2002, countries: EURO12, category: 'economy', severity: 2, scope: 'direct', exposure: 1, effects: {} },
  { id: 'nine-eleven', name: 'Теракты 11 сентября', start: 2001, end: 2001, countries: ['usa'], category: 'politics', severity: 4, scope: 'context' },
  { id: 'zimbabwe-hyperinflation', name: 'Гиперинфляция в Зимбабве', start: 2007, end: 2009, countries: ['zwe'], category: 'economy', severity: 5, scope: 'direct', exposure: 0.8, effects: { stress: 0.35, income: -0.35, migrateChance: 0.04 } },
  { id: 'greek-debt-crisis', name: 'Долговой кризис в Греции', start: 2010, end: 2018, countries: ['grc'], category: 'economy', severity: 4, scope: 'direct', exposure: 0.2, effects: { stress: 0.25, income: -0.15 } },
  { id: 'arab-spring', name: 'Арабская весна', start: 2010, end: 2012, countries: ['tun', 'egy', 'lby', 'yem', 'syr', 'bhr'], category: 'politics', severity: 4, scope: 'direct', exposure: 0.3, effects: { stress: 0.2 } },
  { id: 'venezuela-crisis', name: 'Экономический кризис и гиперинфляция в Венесуэле', start: 2013, end: 2021, countries: ['ven'], category: 'economy', severity: 5, scope: 'direct', exposure: 0.4, effects: { stress: 0.35, income: -0.3, migrateChance: 0.05 }, consequences: 'Миллионы человек эмигрировали.' },
  { id: 'brexit', name: 'Брексит', start: 2016, end: 2020, countries: ['gbr'], category: 'politics', severity: 2, scope: 'context' },
  { id: 'us-civil-rights', name: 'Закон о гражданских правах', start: 1964, end: 1964, countries: ['usa'], category: 'law', severity: 3, scope: 'context' },
];

export function eventsFor(country: string, year: number): HistoryEvent[] {
  return HISTORY.filter((e) => year >= e.start && year <= e.end && (e.countries === '*' || e.countries.includes(country)));
}
