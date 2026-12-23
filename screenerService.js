/**
 * Screens stock list based on user-defined criteria
 */
export const filterStocks = (stocks, criteria = {}) => {
  const { maxPE, minMarketCap, maxRSI, minRSI, sector } = criteria;

  return stocks.filter((stock) => {
    if (sector && sector !== 'ALL' && stock.sector !== sector) return false;
    if (maxPE !== undefined && maxPE !== '' && stock.peRatio > Number(maxPE)) return false;
    if (minMarketCap !== undefined && minMarketCap !== '' && stock.marketCap < Number(minMarketCap)) return false;
    if (maxRSI !== undefined && maxRSI !== '' && stock.rsi > Number(maxRSI)) return false;
    if (minRSI !== undefined && minRSI !== '' && stock.rsi < Number(minRSI)) return false;
    return true;
  });
};

/**
 * Checks price alert triggers against current asset price
 */
export const evaluateAlerts = (alerts, currentPrices = {}) => {
  return alerts.map((alert) => {
    const price = currentPrices[alert.symbol];
    if (price === undefined) return { ...alert, triggered: false };

    let triggered = false;
    if (alert.condition === 'ABOVE' && price >= alert.targetPrice) triggered = true;
    if (alert.condition === 'BELOW' && price <= alert.targetPrice) triggered = true;

    return {
      ...alert,
      currentPrice: price,
      triggered,
      triggeredAt: triggered ? new Date().toISOString() : null,
    };
  });
};

export const createEmptyScreenerState = () => ({ alerts: [], watchlist: [] });

export const normalizeScreenerState = (state) => {
  if (!state || typeof state !== 'object'
    || !Array.isArray(state.alerts)
    || !Array.isArray(state.watchlist)) {
    throw new Error('Invalid screener state');
  }
  if (state.watchlist.length > 100 || state.alerts.length > 100) {
    throw new Error('Screener state is limited to 100 watchlist symbols and alerts');
  }

  const watchlist = [...new Set(state.watchlist.map((symbol) => {
    if (typeof symbol !== 'string') throw new Error('Watchlist symbols must be text');
    const normalized = symbol.trim().toUpperCase();
    if (!/^[A-Z0-9.^=-]{1,15}$/.test(normalized)) {
      throw new Error(`Invalid watchlist symbol: ${symbol}`);
    }
    return normalized;
  }))];

  const alerts = state.alerts.map((alert) => {
    if (!alert || typeof alert !== 'object'
      || typeof alert.id !== 'string'
      || alert.id.length < 1
      || alert.id.length > 64
      || typeof alert.symbol !== 'string'
      || !['ABOVE', 'BELOW'].includes(alert.condition)
      || !Number.isFinite(alert.targetPrice)
      || alert.targetPrice <= 0) {
      throw new Error('Invalid price alert');
    }

    const symbol = alert.symbol.trim().toUpperCase();
    if (!/^[A-Z0-9.^=-]{1,15}$/.test(symbol)) {
      throw new Error(`Invalid alert symbol: ${alert.symbol}`);
    }

    return {
      id: alert.id,
      symbol,
      condition: alert.condition,
      targetPrice: alert.targetPrice,
    };
  });

  return { alerts, watchlist };
};