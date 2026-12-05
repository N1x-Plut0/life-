// Общие типы симуляции. Все системы общаются через эти структуры данных.

export type Sex = 'F' | 'M';

/**
 * Происхождение факта — по ТЗ нужно разделять исторические факты, статистические оценки
 * и случайно сгенерированные (вымышленные) события.
 */
export type Origin = 'history' | 'statistic' | 'estimate' | 'fiction';

export type EventCategory =
  | 'birth' | 'family' | 'education' | 'career' | 'social' | 'economy' | 'environment'
  | 'history' | 'health' | 'technology' | 'migration' | 'death' | 'decision';

export interface LifeEvent {
  year: number;
  age: number;
  category: EventCategory;
  text: string;
  origin: Origin;
  /** 0 — фоновое, 1 — заметное, 2 — важное, 3 — поворотное. */
  weight: 0 | 1 | 2 | 3;
  /** Ссылка на источник/событие исторической БД. */
  ref?: string;
}

export interface Person {
  name: string;
  sex: Sex;
  birthYear: number;
  alive: boolean;
  deathYear?: number;
  /** Скрытый относительный риск смертности (нормирован к среднему 1). */
  rr: number;
}

export interface Parent extends Person {
  role: 'mother' | 'father';
  educationYears: number;
  occupation: string;
  present: boolean;
}

export type Household = 'two_parents' | 'single_mother' | 'single_father' | 'extended' | 'grandparents' | 'adopted' | 'institution';

export interface Family {
  household: Household;
  mother: Parent;
  father: Parent;
  siblings: Person[];
  /** Порядок рождения персонажа (1 = первенец). */
  birthOrder: number;
  /** Плановые даты рождения младших братьев/сестёр. */
  plannedSiblings: number[];
  relationship: number; // 0..1, качество отношений в семье (вымышленный параметр)
  extendedHousehold: boolean;
}

export interface Personality {
  openness: number; conscientiousness: number; extraversion: number; agreeableness: number; neuroticism: number;
}

export interface Access {
  water: boolean; electricityLikely: boolean; internetFrom?: number; healthcare: number; // 0..1
}

export interface Stats {
  health: number; energy: number; mobility: number;
  happiness: number; stress: number; confidence: number; motivation: number;
  family: number; friends: number; romance: number; community: number;
  skills: number; experience: number;
}

export type Employment = 'child' | 'student' | 'employed' | 'self_employed' | 'unemployed' | 'homemaker' | 'retired' | 'not_working';

export interface Economy {
  /** Перцентиль дохода домохозяйства внутри страны (0..1). */
  percentile: number;
  /** Доход на человека, $/день (2017 PPP). Оценка из ВВП, Джини и уровня крайней бедности. */
  incomePerDay: number;
  savings: number; // в месячных доходах
  debt: number;    // в месячных доходах
  housing: 'parents' | 'rent' | 'own' | 'informal' | 'shared';
  employment: Employment;
  occupation?: string;
}

export interface Place { year: number; country: string; place: string; urban: boolean; stateName: string }

export interface Partner { name: string; sex: Sex; since: number; married: boolean; marriedYear?: number; endedYear?: number; endReason?: 'divorce' | 'death' | 'breakup' }

export interface Child extends Person { }

export interface Character {
  seed: string;
  name: string; givenName: string; surname: string;
  sex: Sex;
  birth: { year: number; month: number; day: number };
  country: string;
  stateName: string;       // название государства на момент рождения (СССР, ГДР…)
  birthplace: string;      // тип населённого пункта / регион
  urban: boolean;
  language: string;        // код языка ISO 639-1
  culture: string;         // культурная группа имён
  family: Family;
  personality: Personality;
  /** Генетический/конституциональный фактор здоровья (z-оценка). */
  constitution: number;
  /** Планируемые годы образования (реализуются годами учёбы, могут измениться). */
  plannedSchooling: number;
  /** Перцентиль дохода семьи при рождении (0..1, равномерен по определению). */
  householdPercentile: number;
}

export interface Decision {
  id: string;
  year: number;
  age: number;
  prompt: string;
  options: { id: string; label: string; hint?: string }[];
  /** Выбор в автономном режиме (по характеру), если игрок не ответил. */
  auto: string;
}

export interface LifeState {
  character: Character;
  year: number;
  age: number;
  alive: boolean;
  stats: Stats;
  economy: Economy;
  educationYears: number;
  inSchool: boolean;
  degree: 'none' | 'primary' | 'secondary' | 'tertiary' | 'postgraduate';
  places: Place[];
  current: Place;
  partners: Partner[];
  children: Child[];
  events: LifeEvent[];
  flags: Record<string, number | boolean | string>;
  pending: Decision[];
  decisions: { id: string; year: number; choice: string; label: string }[];
  death?: { year: number; age: number; ageExact: number; cause: string; causeGroup: string; origin: Origin };
}
