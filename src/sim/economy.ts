// Экономическая симуляция: распределение доходов внутри страны.
// Доход на человека моделируется логнормальным распределением:
//   σ — из индекса Джини (World Bank PIP),
//   μ — так, чтобы доля людей ниже $2.15/день совпадала с реальным уровнем крайней бедности;
//   если бедность ≈0% или ≈100% (плохо определяет μ), берём среднее = 60% ВВП на душу (оценка доли потребления).
// Перцентиль персонажа → доход в $ 2017 PPP в день.

import type { Dataset, Quality } from './dataset';
import { clamp, normInv, sigmaFromGini } from './math';

export const POVERTY_LINE = 2.15;

export function incomeDistribution(ds: Dataset, code: string, year: number): { mu: number; sigma: number; q: Quality } {
  const gini = ds.val(code, 'gini', year, 38);
  const sigma = sigmaFromGini(gini.v);
  const epov = ds.get(code, 'epov', year);
  if (epov && epov.v / 100 > 0.01 && epov.v / 100 < 0.97) {
    return { mu: Math.log(POVERTY_LINE) - sigma * normInv(epov.v / 100), sigma, q: epov.q === 'data' ? 'model' : epov.q };
  }
  const gdp = ds.val(code, 'gdp', year, 10000);
  const mean = (gdp.v * 0.6) / 365;
  return { mu: Math.log(mean) - (sigma * sigma) / 2, sigma, q: 'estimate' };
}

export function incomeAt(ds: Dataset, code: string, year: number, percentile: number): number {
  const { mu, sigma } = incomeDistribution(ds, code, year);
  return Math.exp(mu + sigma * normInv(clamp(percentile, 0.005, 0.995)));
}

/**
 * Доля занятых в сельском хозяйстве в зависимости от ВВП на душу.
 * Оценка: логистическая аппроксимация межстрановой зависимости (ILOSTAT / World Bank).
 */
export function agricultureShare(gdpPerCapita: number): number {
  return 0.85 / (1 + Math.exp(1.6 * (Math.log(gdpPerCapita) - Math.log(4500)))) + 0.02;
}

/** Метка уровня жизни для текста. */
export function incomeLabel(perDay: number): string {
  if (perDay < POVERTY_LINE) return 'крайняя бедность';
  if (perDay < 6.85) return 'бедность';
  if (perDay < 20) return 'скромный достаток';
  if (perDay < 60) return 'средний класс';
  if (perDay < 150) return 'обеспеченность';
  return 'богатство';
}
