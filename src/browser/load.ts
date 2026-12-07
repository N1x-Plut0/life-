// Загрузка данных в браузере: world.json сразу, файл страны — по требованию.
import { Dataset, type CountryData, type WorldData } from '../sim/dataset';
import { Mortality } from '../sim/mortality';

const BASE = `${import.meta.env.BASE_URL}data`;

export async function loadWorld(): Promise<{ ds: Dataset; mort: Mortality }> {
  const world = (await (await fetch(`${BASE}/world.json`)).json()) as WorldData;
  const ds = new Dataset(world);
  return { ds, mort: new Mortality(ds) };
}

export async function ensureCountries(ds: Dataset, codes: string[]): Promise<void> {
  await Promise.all(codes.filter((c) => !ds.hasCountry(c)).map(async (c) => {
    ds.addCountry((await (await fetch(`${BASE}/countries/${c}.json`)).json()) as CountryData);
  }));
}

/** Соседи по региону — нужны для возможного бегства от войны. */
export function regionNeighbors(ds: Dataset, code: string): string[] {
  const region = ds.country(code).region;
  return ds.allCountries().filter((c) => c.region === region).map((c) => c.code);
}
