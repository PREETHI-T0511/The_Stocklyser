/**
 * Runs long-only strategy simulations using candle data. Signals are evaluated
 * from completed candles and executed at the next candle's open.
 */
const DEFAULT_COMMISSION_RATE = 0.001;
const DEFAULT_SLIPPAGE_RATE = 0.0005;

function validateCommonInputs(candles, initialCapital, commissionRate, slippageRate) {
  if (!Array.isArray(candles) || candles.length === 0) {
    throw new Error('Historical candle data is required');
  }
  if (!Number.isFinite(initialCapital) || initialCapital <= 0) {
    throw new Error('Initial capital must be greater than zero');
  }
  if (!Number.isFinite(commissionRate) || commissionRate < 0
    || !Number.isFinite(slippageRate) || slippageRate < 0) {
    throw new Error('Commission and slippage rates must be zero or greater');
  }
  if (candles.some((candle) => (
    !Number.isFinite(candle.open)
    || candle.open <= 0
    || !Number.isFinite(candle.close)
    || candle.close <= 0
  ))) {
    throw new Error('Candles must have positive open and close prices');
  }
}

function percentageReturn(finalValue, initialCapital) {
  return Number((((finalValue - initialCapital) / initialCapital) * 100).toFixed(2));
}

function maximumDrawdown(equityCurve, initialCapital) {
  let peak = initialCapital;
  let maxDrawdown = 0;
  for (const point of equityCurve) {
    if (point.portfolioValue > peak) peak = point.portfolioValue;
    const drawdown = ((peak - point.portfolioValue) / peak) * 100;
    if (drawdown > maxDrawdown) maxDrawdown = drawdown;
  }
  return Number(maxDrawdown.toFixed(2));
}

function calculateBuyAndHoldBenchmark(candles, initialCapital, commissionRate, slippageRate) {
  const executionPrice = candles[0].open * (1 + slippageRate);
  const shares = initialCapital / (executionPrice * (1 + commissionRate));
  const grossCost = shares * executionPrice;
  const fee = grossCost * commissionRate;
  const cash = Math.max(0, initialCapital - grossCost - fee);
  const equityCurve = candles.map((candle) => ({
    time: candle.time,
    portfolioValue: Number((cash + shares * candle.close).toFixed(2)),
  }));
  const finalValue = equityCurve[equityCurve.length - 1].portfolioValue;
  const trade = {
    type: 'BUY',
    date: candles[0].time,
    price: Number(executionPrice.toFixed(2)),
    shares: Number(shares.toFixed(6)),
    fee: Number(fee.toFixed(2)),
  };

  return {
    initialCapital,
    finalValue,
    totalReturnPercent: percentageReturn(finalValue, initialCapital),
    maxDrawdownPercent: maximumDrawdown(equityCurve, initialCapital),
    totalTrades: 1,
    completedTrades: 0,
    winRatePercent: null,
    trades: [trade],
    equityCurve,
  };
}

function summarizeStrategy({
  strategy,
  strategyName,
  parameters,
  candles,
  initialCapital,
  commissionRate,
  slippageRate,
  trades,
  strategyCurve,
}) {
  const benchmark = calculateBuyAndHoldBenchmark(
    candles,
    initialCapital,
    commissionRate,
    slippageRate,
  );
  const equityCurve = strategyCurve.map((point, index) => ({
    ...point,
    benchmarkValue: benchmark.equityCurve[index].portfolioValue,
  }));
  const finalValue = equityCurve[equityCurve.length - 1].portfolioValue;
  const closedTrades = trades.filter((trade) => (
    trade.type === 'SELL' && Number.isFinite(trade.realizedPnl)
  ));
  const winningTrades = closedTrades.filter((trade) => trade.realizedPnl > 0).length;

  return {
    strategy,
    strategyName,
    parameters,
    initialCapital,
    finalValue,
    totalReturnPercent: percentageReturn(finalValue, initialCapital),
    maxDrawdownPercent: maximumDrawdown(equityCurve, initialCapital),
    totalTrades: trades.length,
    completedTrades: closedTrades.length,
    winRatePercent: closedTrades.length
      ? Number(((winningTrades / closedTrades.length) * 100).toFixed(2))
      : null,
    commissionRate,
    slippageRate,
    trades,
    equityCurve,
    benchmark,
  };
}

function runSMACrossoverBacktest(
  candles,
  shortPeriod = 5,
  longPeriod = 20,
  initialCapital = 10000,
  commissionRate = DEFAULT_COMMISSION_RATE,
  slippageRate = DEFAULT_SLIPPAGE_RATE,
) {
  if (!candles || candles.length < longPeriod) {
    throw new Error('Insufficient historical candle data for chosen periods');
  }
  if (!Number.isSafeInteger(shortPeriod) || shortPeriod < 1
    || !Number.isSafeInteger(longPeriod) || longPeriod <= shortPeriod) {
    throw new Error('SMA periods must be positive integers and the fast period must be shorter');
  }
  validateCommonInputs(candles, initialCapital, commissionRate, slippageRate);

  let cash = initialCapital;
  let shares = 0;
  let positionCost = 0;
  const strategyCurve = [];
  const trades = [];

  // Keep the existing SMA signal timing and order execution behavior unchanged.
  for (let i = 0; i < candles.length; i++) {
    const currentCandle = candles[i];

    if (i >= longPeriod) {
      const pastShortSlice = candles.slice(i - shortPeriod, i);
      const pastLongSlice = candles.slice(i - longPeriod, i);

      const shortSMA = pastShortSlice.reduce((acc, candle) => acc + candle.close, 0) / shortPeriod;
      const longSMA = pastLongSlice.reduce((acc, candle) => acc + candle.close, 0) / longPeriod;

      const prevShortSlice = candles.slice(i - shortPeriod - 1, i - 1);
      const prevLongSlice = candles.slice(i - longPeriod - 1, i - 1);

      const prevShortSMA = prevShortSlice.reduce((acc, candle) => acc + candle.close, 0) / shortPeriod;
      const prevLongSMA = prevLongSlice.reduce((acc, candle) => acc + candle.close, 0) / longPeriod;

      if (prevShortSMA <= prevLongSMA && shortSMA > longSMA && cash > 0) {
        const executionPrice = currentCandle.open * (1 + slippageRate);
        const buyableShares = Math.floor(cash / executionPrice);

        if (buyableShares > 0) {
          const tradeCost = buyableShares * executionPrice;
          const fee = tradeCost * commissionRate;
          cash -= (tradeCost + fee);
          shares += buyableShares;
          positionCost = tradeCost + fee;

          trades.push({
            type: 'BUY',
            date: currentCandle.time,
            price: Number(executionPrice.toFixed(2)),
            shares: buyableShares,
            fee: Number(fee.toFixed(2)),
          });
        }
      } else if (prevShortSMA >= prevLongSMA && shortSMA < longSMA && shares > 0) {
        const executionPrice = currentCandle.open * (1 - slippageRate);
        const grossProceeds = shares * executionPrice;
        const fee = grossProceeds * commissionRate;
        cash += (grossProceeds - fee);

        trades.push({
          type: 'SELL',
          date: currentCandle.time,
          price: Number(executionPrice.toFixed(2)),
          shares,
          fee: Number(fee.toFixed(2)),
          realizedPnl: Number((grossProceeds - fee - positionCost).toFixed(2)),
        });

        shares = 0;
        positionCost = 0;
      }
    }

    strategyCurve.push({
      time: currentCandle.time,
      portfolioValue: Number((cash + shares * currentCandle.close).toFixed(2)),
    });
  }

  return summarizeStrategy({
    strategy: 'sma',
    strategyName: 'SMA Crossover',
    parameters: { shortPeriod, longPeriod },
    candles,
    initialCapital,
    commissionRate,
    slippageRate,
    trades,
    strategyCurve,
  });
}

function calculateRsiValues(candles, period) {
  const values = Array(candles.length).fill(null);
  let averageGain = 0;
  let averageLoss = 0;

  for (let i = 1; i <= period; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change > 0) averageGain += change;
    else averageLoss -= change;
  }
  averageGain /= period;
  averageLoss /= period;

  const toRsi = (gain, loss) => {
    if (gain === 0 && loss === 0) return 50;
    if (loss === 0) return 100;
    const relativeStrength = gain / loss;
    return 100 - (100 / (1 + relativeStrength));
  };

  values[period] = toRsi(averageGain, averageLoss);
  for (let i = period + 1; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);
    averageGain = ((averageGain * (period - 1)) + gain) / period;
    averageLoss = ((averageLoss * (period - 1)) + loss) / period;
    values[i] = toRsi(averageGain, averageLoss);
  }
  return values;
}

function runSignalBacktest({
  candles,
  strategy,
  strategyName,
  parameters,
  signalAtIndex,
  initialCapital,
  commissionRate,
  slippageRate,
}) {
  validateCommonInputs(candles, initialCapital, commissionRate, slippageRate);

  let cash = initialCapital;
  let shares = 0;
  let positionCost = 0;
  const trades = [];
  const strategyCurve = [];

  for (let i = 0; i < candles.length; i++) {
    const candle = candles[i];
    const signal = signalAtIndex(i);

    if (signal === 'BUY' && shares === 0) {
      const executionPrice = candle.open * (1 + slippageRate);
      const buyableShares = Math.floor(cash / (executionPrice * (1 + commissionRate)));
      if (buyableShares > 0) {
        const tradeCost = buyableShares * executionPrice;
        const fee = tradeCost * commissionRate;
        cash -= tradeCost + fee;
        shares = buyableShares;
        positionCost = tradeCost + fee;
        trades.push({
          type: 'BUY',
          date: candle.time,
          price: Number(executionPrice.toFixed(2)),
          shares: buyableShares,
          fee: Number(fee.toFixed(2)),
        });
      }
    } else if (signal === 'SELL' && shares > 0) {
      const executionPrice = candle.open * (1 - slippageRate);
      const grossProceeds = shares * executionPrice;
      const fee = grossProceeds * commissionRate;
      cash += grossProceeds - fee;
      trades.push({
        type: 'SELL',
        date: candle.time,
        price: Number(executionPrice.toFixed(2)),
        shares,
        fee: Number(fee.toFixed(2)),
        realizedPnl: Number((grossProceeds - fee - positionCost).toFixed(2)),
      });
      shares = 0;
      positionCost = 0;
    }

    strategyCurve.push({
      time: candle.time,
      portfolioValue: Number((cash + shares * candle.close).toFixed(2)),
    });
  }

  return summarizeStrategy({
    strategy,
    strategyName,
    parameters,
    candles,
    initialCapital,
    commissionRate,
    slippageRate,
    trades,
    strategyCurve,
  });
}

function runRSIMeanReversionBacktest(
  candles,
  rsiPeriod = 14,
  oversoldThreshold = 30,
  overboughtThreshold = 70,
  initialCapital = 10000,
  commissionRate = DEFAULT_COMMISSION_RATE,
  slippageRate = DEFAULT_SLIPPAGE_RATE,
) {
  if (!Array.isArray(candles)
    || !Number.isSafeInteger(rsiPeriod) || rsiPeriod < 2
    || candles.length < rsiPeriod + 2) {
    throw new Error('Insufficient historical candle data for the RSI period');
  }
  if (!Number.isFinite(oversoldThreshold) || !Number.isFinite(overboughtThreshold)
    || oversoldThreshold < 0 || overboughtThreshold > 100
    || oversoldThreshold >= overboughtThreshold) {
    throw new Error('RSI thresholds must be between 0 and 100 with oversold below overbought');
  }
  const rsi = calculateRsiValues(candles, rsiPeriod);

  return runSignalBacktest({
    candles,
    strategy: 'rsi',
    strategyName: 'RSI Mean-Reversion',
    parameters: { rsiPeriod, oversoldThreshold, overboughtThreshold },
    signalAtIndex: (i) => {
      const previousRsi = rsi[i - 1];
      if (previousRsi === null || previousRsi === undefined) return null;
      if (previousRsi <= oversoldThreshold) return 'BUY';
      if (previousRsi >= overboughtThreshold) return 'SELL';
      return null;
    },
    initialCapital,
    commissionRate,
    slippageRate,
  });
}

function calculateEmaValues(values, period) {
  const ema = Array(values.length).fill(null);
  if (values.length < period) return ema;

  let current = values.slice(0, period).reduce((total, value) => total + value, 0) / period;
  ema[period - 1] = current;
  const multiplier = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    current = (values[i] * multiplier) + (current * (1 - multiplier));
    ema[i] = current;
  }
  return ema;
}

function calculateMacdValues(candles, fastPeriod, slowPeriod, signalPeriod) {
  const closes = candles.map((candle) => candle.close);
  const fastEma = calculateEmaValues(closes, fastPeriod);
  const slowEma = calculateEmaValues(closes, slowPeriod);
  const macd = closes.map((_, i) => (
    fastEma[i] === null || slowEma[i] === null ? null : fastEma[i] - slowEma[i]
  ));
  const signal = Array(candles.length).fill(null);
  const firstMacdIndex = slowPeriod - 1;
  const firstSignalIndex = firstMacdIndex + signalPeriod - 1;

  if (firstSignalIndex < candles.length) {
    let current = macd
      .slice(firstMacdIndex, firstSignalIndex + 1)
      .reduce((total, value) => total + value, 0) / signalPeriod;
    signal[firstSignalIndex] = current;
    const multiplier = 2 / (signalPeriod + 1);
    for (let i = firstSignalIndex + 1; i < candles.length; i++) {
      current = (macd[i] * multiplier) + (current * (1 - multiplier));
      signal[i] = current;
    }
  }

  return { macd, signal };
}

function runMACDCrossoverBacktest(
  candles,
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
  initialCapital = 10000,
  commissionRate = DEFAULT_COMMISSION_RATE,
  slippageRate = DEFAULT_SLIPPAGE_RATE,
) {
  if (!Array.isArray(candles)
    || !Number.isSafeInteger(fastPeriod) || fastPeriod < 1
    || !Number.isSafeInteger(slowPeriod) || slowPeriod <= fastPeriod
    || !Number.isSafeInteger(signalPeriod) || signalPeriod < 1
    || candles.length < slowPeriod + signalPeriod + 1) {
    throw new Error('Insufficient historical candle data or invalid MACD periods');
  }
  const { macd, signal } = calculateMacdValues(candles, fastPeriod, slowPeriod, signalPeriod);

  return runSignalBacktest({
    candles,
    strategy: 'macd',
    strategyName: 'MACD Crossover',
    parameters: { fastPeriod, slowPeriod, signalPeriod },
    signalAtIndex: (i) => {
      const previousIndex = i - 2;
      const currentIndex = i - 1;
      if (previousIndex < 0
        || macd[previousIndex] === null
        || signal[previousIndex] === null
        || macd[currentIndex] === null
        || signal[currentIndex] === null) {
        return null;
      }
      if (macd[previousIndex] <= signal[previousIndex]
        && macd[currentIndex] > signal[currentIndex]) {
        return 'BUY';
      }
      if (macd[previousIndex] >= signal[previousIndex]
        && macd[currentIndex] < signal[currentIndex]) {
        return 'SELL';
      }
      return null;
    },
    initialCapital,
    commissionRate,
    slippageRate,
  });
}

function runStrategyBacktest(candles, options = {}) {
  const {
    strategy = 'sma',
    initialCapital = 10000,
    commissionRate = DEFAULT_COMMISSION_RATE,
    slippageRate = DEFAULT_SLIPPAGE_RATE,
    shortPeriod = 5,
    longPeriod = 20,
    rsiPeriod = 14,
    oversoldThreshold = 30,
    overboughtThreshold = 70,
    fastPeriod = 12,
    slowPeriod = 26,
    signalPeriod = 9,
  } = options;

  if (strategy === 'sma') {
    return runSMACrossoverBacktest(
      candles,
      shortPeriod,
      longPeriod,
      initialCapital,
      commissionRate,
      slippageRate,
    );
  }
  if (strategy === 'rsi') {
    return runRSIMeanReversionBacktest(
      candles,
      rsiPeriod,
      oversoldThreshold,
      overboughtThreshold,
      initialCapital,
      commissionRate,
      slippageRate,
    );
  }
  if (strategy === 'macd') {
    return runMACDCrossoverBacktest(
      candles,
      fastPeriod,
      slowPeriod,
      signalPeriod,
      initialCapital,
      commissionRate,
      slippageRate,
    );
  }
  throw new Error(`Unsupported backtest strategy: ${strategy}`);
}

module.exports = {
  runSMACrossoverBacktest,
  runRSIMeanReversionBacktest,
  runMACDCrossoverBacktest,
  runStrategyBacktest,
};
