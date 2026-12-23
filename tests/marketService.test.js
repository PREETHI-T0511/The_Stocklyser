import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const marketService = require('../marketService.cjs');

const FIXED_NOW = Date.UTC(2026, 0, 5, 12, 0, 0);

function jsonResponse(body) {
  return {
    ok: true,
    json: async () => body,
  };
}

function chartResponse(close) {
  return {
    chart: {
      result: [{
        meta: {
          symbol: 'AAPL',
          longName: 'Apple Inc.',
          regularMarketPrice: close,
          chartPreviousClose: close - 1,
        },
        timestamp: [Date.UTC(2026, 0, 2) / 1000],
        indicators: {
          quote: [{
            open: [close - 1],
            high: [close + 1],
            low: [close - 2],
            close: [close],
            volume: [1000],
          }],
        },
      }],
    },
  };
}

describe('market service TTL and stale cache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
    vi.stubEnv('MARKET_UPSTREAM_MAX_RETRIES', '0');
    vi.stubEnv('MARKET_CHART_SHORT_TTL_SECONDS', '10');
    vi.stubEnv('MARKET_SEARCH_TTL_SECONDS', '5');
    vi.stubGlobal('fetch', vi.fn());
    marketService.clearMarketCache();
  });

  afterEach(() => {
    marketService.clearMarketCache();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  test('serves repeated chart requests from cache until their TTL expires', async () => {
    fetch.mockResolvedValue(jsonResponse(chartResponse(150)));

    const first = await marketService.getChart('aapl', '1mo', '1d');
    const second = await marketService.getChart('AAPL', '1mo', '1d');

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(first.candles[0].close).toBe(150);
    expect(second.stale).toBe(false);
    expect(second.cachedAt).toBe(new Date(FIXED_NOW).toISOString());

    vi.advanceTimersByTime(10001);
    fetch.mockResolvedValueOnce(jsonResponse(chartResponse(155)));
    const refreshed = await marketService.getChart('AAPL', '1mo', '1d');

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(refreshed.candles[0].close).toBe(155);
    expect(refreshed.stale).toBe(false);
  });

  test('returns expired search results as stale after an upstream rate limit', async () => {
    fetch.mockResolvedValueOnce(jsonResponse({
      quotes: [{ symbol: 'TSLA', shortname: 'Tesla, Inc.', exchange: 'NMS', quoteType: 'EQUITY' }],
    }));

    const fresh = await marketService.searchSymbols('Tesla');
    expect(fresh.results[0].symbol).toBe('TSLA');
    expect(fresh.stale).toBe(false);

    vi.advanceTimersByTime(5001);
    fetch.mockResolvedValueOnce({ ok: false, status: 429 });
    const fallback = await marketService.searchSymbols('tesla');

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fallback.results).toEqual(fresh.results);
    expect(fallback.stale).toBe(true);
    expect(fallback.cachedAt).toBe(fresh.cachedAt);
  });

  test('returns the last chart snapshot as stale when the upstream request times out', async () => {
    fetch.mockResolvedValueOnce(jsonResponse(chartResponse(150)));
    const fresh = await marketService.getChart('AAPL', '1mo', '1d');

    vi.advanceTimersByTime(10001);
    fetch.mockRejectedValueOnce(new Error('upstream request timed out'));
    const fallback = await marketService.getChart('AAPL', '1mo', '1d');

    expect(fallback.candles).toEqual(fresh.candles);
    expect(fallback.stale).toBe(true);
    expect(fallback.cachedAt).toBe(fresh.cachedAt);
  });

  test('propagates upstream errors when no cached snapshot exists', async () => {
    fetch.mockResolvedValue({ ok: false, status: 503 });

    await expect(marketService.getChart('AAPL', '1mo', '1d'))
      .rejects.toThrow('Market provider responded with HTTP 503');
  });
});
