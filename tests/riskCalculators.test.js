import { describe, test, expect } from 'vitest';
import {
  calculateSharpeRatio,
  calculateBeta,
  calculateValueAtRisk,
  calculateMonteCarloProjection,
  calculateStressTest,
} from '../riskCalculators';

describe('Portfolio Risk Analytics Suite', () => {
  const portfolioReturns = [0.02, -0.01, 0.03, -0.02, 0.015];
  const benchmarkReturns = [0.01, -0.005, 0.02, -0.01, 0.01];

  test('calculateSharpeRatio returns numeric ratio', () => {
    const sharpe = calculateSharpeRatio(portfolioReturns);
    expect(typeof sharpe).toBe('number');
  });

  test('calculateBeta calculates market sensitivity correctly', () => {
    const beta = calculateBeta(portfolioReturns, benchmarkReturns);
    expect(beta).toBeGreaterThan(0);
  });

  test('calculateValueAtRisk computes non-negative maximum expected loss', () => {
    const var95 = calculateValueAtRisk(100000, portfolioReturns);
    expect(var95).toBeGreaterThanOrEqual(0);
  });

  test('stress scenario applies beta and volatility shocks using portfolio weights', () => {
    const positions = [
      { symbol: 'A', weight: 0.6, beta: 1, volatility: 0.2 },
      { symbol: 'B', weight: 0.4, beta: 2, volatility: 0.3 },
    ];
    const scenarios = [{
      id: 'test-shock',
      name: 'Test shock',
      marketShock: -0.1,
      volatilityShock: -0.5,
    }];

    const [result] = calculateStressTest(10000, positions, scenarios);

    expect(result.portfolioReturnPercent).toBe(-26);
    expect(result.drawdownPercent).toBe(26);
    expect(result.estimatedLoss).toBe(2600);
    expect(result.stressedValue).toBe(7400);
  });

  test('seeded Monte Carlo returns repeatable, ordered percentile paths', () => {
    const positions = [
      { symbol: 'Market', weight: 0.7, beta: 1, volatility: 0.18 },
      { symbol: 'Technology', weight: 0.3, beta: 1.3, volatility: 0.28 },
    ];
    const options = { horizonMonths: 6, numPaths: 500, seed: 917 };
    const first = calculateMonteCarloProjection(50000, positions, options);
    const second = calculateMonteCarloProjection(50000, positions, options);

    expect(first.terminalValues).toEqual(second.terminalValues);
    expect(first.paths).toEqual(second.paths);
    expect(first.paths).toHaveLength(500);
    expect(first.paths[0]).toHaveLength(127);
    expect(first.percentileBands.every((band) => band.p10 <= band.p50 && band.p50 <= band.p90)).toBe(true);
    expect(first.terminalValues.p10).toBeLessThanOrEqual(first.terminalValues.p50);
    expect(first.terminalValues.p50).toBeLessThanOrEqual(first.terminalValues.p90);
  });
});