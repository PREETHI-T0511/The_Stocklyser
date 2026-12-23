import { describe, test, expect } from 'vitest';
import {
  runMACDCrossoverBacktest,
  runRSIMeanReversionBacktest,
  runSMACrossoverBacktest,
} from '../backtestService.cjs';

describe('Strategy Backtest Engine', () => {
  const mockCandles = Array.from({ length: 50 }, (_, i) => ({
    time: `2026-01-${(i + 1).toString().padStart(2, '0')}`,
    open: 100 + i,
    high: 102 + i,
    low: 99 + i,
    close: 101 + i,
    volume: 1000,
  }));

  test('deducts transaction fees and slippage on executed trades', () => {
    const results = runSMACrossoverBacktest(mockCandles, 5, 10, 10000, 0.001, 0.0005);

    expect(results.initialCapital).toBe(10000);
    expect(results.equityCurve.length).toBe(50);
    
    if (results.trades.length > 0) {
      expect(results.trades[0].fee).toBeGreaterThan(0);
    }
  });

  test('calculates maximum drawdown accurately without going negative', () => {
    const results = runSMACrossoverBacktest(mockCandles, 5, 10, 10000);
    expect(results.maxDrawdownPercent).toBeGreaterThanOrEqual(0);
    expect(results.maxDrawdownPercent).toBeLessThanOrEqual(100);
  });

  test('RSI mean-reversion enters after oversold and exits after overbought signals', () => {
    const closes = [100, 90, 80, 70, 80, 90, 100, 90, 80, 70, 80, 90];
    const candles = closes.map((close, index) => ({
      time: `day-${index}`,
      open: close,
      close,
    }));

    const results = runRSIMeanReversionBacktest(candles, 2, 30, 70, 10000, 0, 0);

    expect(results.trades.slice(0, 2).map((trade) => trade.type)).toEqual(['BUY', 'SELL']);
    expect(results.trades[0].date).toBe('day-3');
    expect(results.trades[1].date).toBe('day-6');
    expect(results.completedTrades).toBe(1);
    expect(results.winRatePercent).toBe(100);
  });

  test('MACD crossover creates trades from configured periods', () => {
    const closes = [10, 9, 8, 7, 8, 9, 10, 11, 10, 9, 8, 7, 6, 7, 8, 9, 10, 11, 10, 9];
    const candles = closes.map((close, index) => ({
      time: `day-${index}`,
      open: close,
      close,
    }));

    const results = runMACDCrossoverBacktest(candles, 2, 4, 2, 10000, 0, 0);

    expect(results.parameters).toEqual({ fastPeriod: 2, slowPeriod: 4, signalPeriod: 2 });
    expect(results.trades.length).toBeGreaterThanOrEqual(2);
    expect(results.trades[0].type).toBe('BUY');
    expect(results.trades[0].date).toBe('day-14');
  });

  test('buy-and-hold benchmark uses matching dates, starting capital, and transaction costs', () => {
    const candles = [
      { time: 'day-1', open: 100, close: 102 },
      { time: 'day-2', open: 103, close: 110 },
      { time: 'day-3', open: 109, close: 105 },
    ];
    const initialCapital = 1000;
    const commissionRate = 0.01;
    const slippageRate = 0.02;
    const results = runSMACrossoverBacktest(candles, 1, 2, initialCapital, commissionRate, slippageRate);
    const benchmark = results.benchmark;
    const expectedShares = initialCapital / (100 * (1 + slippageRate) * (1 + commissionRate));
    const expectedFirstValue = expectedShares * 102;

    expect(benchmark.initialCapital).toBe(initialCapital);
    expect(benchmark.equityCurve.map((point) => point.time)).toEqual(candles.map((candle) => candle.time));
    expect(results.equityCurve.map((point) => point.benchmarkValue)).toEqual(
      benchmark.equityCurve.map((point) => point.portfolioValue),
    );
    expect(benchmark.equityCurve[0].portfolioValue).toBe(Number(expectedFirstValue.toFixed(2)));
    expect(benchmark.trades[0].fee).toBeGreaterThan(0);
    expect(benchmark.winRatePercent).toBeNull();
  });
});