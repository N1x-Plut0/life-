// Загрузка данных из public/data для Node (консоль, тесты).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Dataset, type CountryData, type WorldData } from '../sim/dataset';
import { Mortality } from '../sim/mortality';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/data');

let cached: { ds: Dataset; mort: Mortality } | null = null;

export function loadAll(): { ds: Dataset; mort: Mortality } {
  if (cached) return cached;
  const world = JSON.parse(fs.readFileSync(path.join(DATA, 'world.json'), 'utf8')) as WorldData;
  const ds = new Dataset(world);
  for (const c of world.countries) {
    ds.addCountry(JSON.parse(fs.readFileSync(path.join(DATA, 'countries', `${c.code}.json`), 'utf8')) as CountryData);
  }
  cached = { ds, mort: new Mortality(ds) };
  return cached;
}
