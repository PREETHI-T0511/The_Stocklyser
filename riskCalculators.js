/**
 * Calculates Sharpe Ratio
 * Sharpe = (Mean Return - Risk Free Rate) / Standard Deviation of Returns
 */
export const calculateSharpeRatio = (returns, riskFreeRate = 0.02) => {
  if (!returns || returns.length === 0) return 0;
  const meanReturn = returns.reduce((acc, val) => acc + val, 0) / returns.length;
  const variance = returns.reduce((acc, val) => acc + Math.pow(val - meanReturn, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);

  if (stdDev === 0) return 0;
  return parseFloat(((meanReturn - riskFreeRate) / stdDev).toFixed(2));
};

/**
 * Calculates Portfolio Beta relative to Benchmark Returns
 * Beta = Covariance(Portfolio, Benchmark) / Variance(Benchmark)
 */
export const calculateBeta = (portfolioReturns, benchmarkReturns) => {
  if (!portfolioReturns || !benchmarkReturns || portfolioReturns.length !== benchmarkReturns.length || portfolioReturns.length === 0) {
    return 1.0;
  }

  const meanPort = portfolioReturns.reduce((acc, val) => acc + val, 0) / portfolioReturns.length;
  const meanBench = benchmarkReturns.reduce((acc, val) => acc + val, 0) / benchmarkReturns.length;

  let covariance = 0;
  let benchVariance = 0;

  for (let i = 0; i < portfolioReturns.length; i++) {
    covariance += (portfolioReturns[i] - meanPort) * (benchmarkReturns[i] - meanBench);
    benchVariance += Math.pow(benchmarkReturns[i] - meanBench, 2);
  }

  if (benchVariance === 0) return 1.0;
  return parseFloat((covariance / benchVariance).toFixed(2));
};

/**
 * Calculates Value at Risk (VaR) at 95% confidence level (Z = 1.645)
 */
export const calculateValueAtRisk = (portfolioValue, returns, confidence = 0.95) => {
  if (!returns || returns.length === 0) return 0;
  const meanReturn = returns.reduce((acc, val) => acc + val, 0) / returns.length;
  const variance = returns.reduce((acc, val) => acc + Math.pow(val - meanReturn, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);

  // Z-score for 95% confidence
  const zScore = confidence === 0.99 ? 2.326 : 1.645;
  const varPercent = zScore * stdDev - meanReturn;

  return parseFloat((portfolioValue * Math.max(0, varPercent)).toFixed(2));
};

export const HISTORICAL_STRESS_SCENARIOS = [
  {
    id: 'covid-2020',
    name: '2020 COVID-style shock',
    marketShock: -0.34,
    volatilityShock: -0.5,
  },
  {
    id: 'rate-hikes-2022',
    name: '2022 rate-hike drawdown',
    marketShock: -0.20,
    volatilityShock: -0.35,
  },
  {
    id: 'crypto-commodity-spike',
    name: 'Crypto/commodity volatility spike',
    marketShock: -0.08,
    volatilityShock: -1.25,
  },
];

function normalizePositions(positions) {
  if (!Array.isArray(positions) || positions.length === 0) {
    throw new Error('At least one portfolio position is required');
  }
  if (positions.some((position) => (
    !position
    || !Number.isFinite(position.weight) || position.weight < 0
    || !Number.isFinite(position.beta)
    || !Number.isFinite(position.volatility) || position.volatility < 0
  ))) {
    throw new Error('Each position needs a non-negative weight and volatility, plus a finite beta');
  }

  const totalWeight = positions.reduce((total, position) => total + position.weight, 0);
  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    throw new Error('Portfolio weights must have a positive total');
  }

  return positions.map((position) => ({ ...position, weight: position.weight / totalWeight }));
}

/**
 * Estimates portfolio loss for a market shock plus a volatility-scaled
 * idiosyncratic shock. Weights are normalized before aggregating asset impacts.
 */
export function calculateStressTest(
  portfolioValue,
  positions,
  scenarios = HISTORICAL_STRESS_SCENARIOS,
) {
  if (!Number.isFinite(portfolioValue) || portfolioValue <= 0) {
    throw new Error('Portfolio value must be greater than zero');
  }
  if (!Array.isArray(scenarios) || scenarios.length === 0) {
    throw new Error('At least one stress scenario is required');
  }
  const normalizedPositions = normalizePositions(positions);

  return scenarios.map((scenario) => {
    if (!Number.isFinite(scenario.marketShock) || !Number.isFinite(scenario.volatilityShock)) {
      throw new Error('Stress scenarios need finite market and volatility shocks');
    }
    const portfolioReturn = normalizedPositions.reduce((total, position) => {
      const positionReturn = Math.max(
        -1,
        (position.beta * scenario.marketShock)
          + (position.volatility * scenario.volatilityShock),
      );
      return total + (position.weight * positionReturn);
    }, 0);
    const stressedValue = portfolioValue * (1 + portfolioReturn);
    const estimatedLoss = Math.max(0, portfolioValue - stressedValue);

    return {
      id: scenario.id,
      name: scenario.name,
      portfolioReturnPercent: Number((portfolioReturn * 100).toFixed(2)),
      drawdownPercent: Number((Math.max(0, -portfolioReturn) * 100).toFixed(2)),
      estimatedLoss: Number(estimatedLoss.toFixed(2)),
      stressedValue: Number(stressedValue.toFixed(2)),
    };
  });
}

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sortedValues, fraction) {
  const position = (sortedValues.length - 1) * fraction;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const result = sortedValues[lowerIndex]
    + ((sortedValues[upperIndex] - sortedValues[lowerIndex]) * (position - lowerIndex));
  return Number(result.toFixed(2));
}

/**
 * Runs a seeded geometric-Brownian projection. The portfolio volatility uses
 * the weighted sum of holding volatilities (a conservative perfect-correlation
 * assumption); annual expected return is beta-weighted against a 5% market
 * premium and 3% risk-free rate unless a position supplies its own estimate.
 */
export function calculateMonteCarloProjection(
  portfolioValue,
  positions,
  { horizonMonths = 6, numPaths = 750, seed = 42 } = {},
) {
  if (!Number.isFinite(portfolioValue) || portfolioValue <= 0) {
    throw new Error('Portfolio value must be greater than zero');
  }
  if (!Number.isSafeInteger(horizonMonths) || horizonMonths < 1 || horizonMonths > 60) {
    throw new Error('Projection horizon must be an integer from 1 to 60 months');
  }
  if (!Number.isSafeInteger(numPaths) || numPaths < 1 || numPaths > 1000) {
    throw new Error('Monte Carlo path count must be an integer from 1 to 1000');
  }
  if (!Number.isSafeInteger(seed)) {
    throw new Error('Monte Carlo seed must be an integer');
  }

  const normalizedPositions = normalizePositions(positions);
  const annualReturn = normalizedPositions.reduce((total, position) => {
    const expectedReturn = position.expectedAnnualReturn ?? (0.03 + (position.beta * 0.05));
    if (!Number.isFinite(expectedReturn)) {
      throw new Error('Expected annual returns must be finite');
    }
    return total + (position.weight * expectedReturn);
  }, 0);
  const annualVolatility = normalizedPositions.reduce(
    (total, position) => total + (position.weight * position.volatility),
    0,
  );
  const days = horizonMonths * 21;
  const random = createSeededRandom(seed);
  const paths = [];

  for (let pathIndex = 0; pathIndex < numPaths; pathIndex++) {
    const path = [portfolioValue];
    let value = portfolioValue;
    for (let day = 0; day < days; day++) {
      const uniformOne = Math.max(random(), Number.EPSILON);
      const uniformTwo = random();
      const standardNormal = Math.sqrt(-2 * Math.log(uniformOne))
        * Math.cos(2 * Math.PI * uniformTwo);
      const dailyReturn = Math.exp(
        ((annualReturn - (0.5 * annualVolatility ** 2)) / 252)
          + ((annualVolatility / Math.sqrt(252)) * standardNormal),
      ) - 1;
      value *= (1 + dailyReturn);
      path.push(value);
    }
    paths.push(path);
  }

  const percentileBands = Array.from({ length: days + 1 }, (_, day) => {
    const dailyValues = paths.map((path) => path[day]).sort((a, b) => a - b);
    return {
      day,
      p10: percentile(dailyValues, 0.1),
      p50: percentile(dailyValues, 0.5),
      p90: percentile(dailyValues, 0.9),
    };
  });
  const terminalValues = percentileBands[days];

  return {
    horizonMonths,
    numPaths,
    seed,
    initialValue: portfolioValue,
    annualExpectedReturn: Number((annualReturn * 100).toFixed(2)),
    annualVolatility: Number((annualVolatility * 100).toFixed(2)),
    terminalValues: {
      p10: terminalValues.p10,
      p50: terminalValues.p50,
      p90: terminalValues.p90,
    },
    percentileBands,
    paths: paths.map((path) => path.map((value) => Number(value.toFixed(2)))),
  };
}