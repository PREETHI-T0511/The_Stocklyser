import React, { useMemo, useState } from 'react';
import {
  calculateSharpeRatio,
  calculateBeta,
  calculateValueAtRisk,
  calculateStressTest,
  calculateMonteCarloProjection,
} from './riskCalculators';
import './portfolioRisk.css';

const SAMPLE_POSITIONS = [
  { symbol: 'US Market', weight: 0.55, beta: 1.0, volatility: 0.18 },
  { symbol: 'Technology', weight: 0.25, beta: 1.25, volatility: 0.3 },
  { symbol: 'Bitcoin', weight: 0.1, beta: 1.6, volatility: 0.65 },
  { symbol: 'Gold', weight: 0.1, beta: 0.2, volatility: 0.2 },
];

const formatCurrency = (value) => `$${Number(value).toLocaleString(undefined, {
  maximumFractionDigits: 0,
})}`;

function ProjectionChart({ bands }) {
  const width = 900;
  const height = 270;
  const padding = { top: 16, right: 20, bottom: 20, left: 20 };
  const minValue = Math.min(...bands.map((band) => band.p10));
  const maxValue = Math.max(...bands.map((band) => band.p90));
  const range = maxValue - minValue || 1;
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const pointFor = (value, index) => {
    const x = padding.left + (index / Math.max(1, bands.length - 1)) * chartWidth;
    const y = padding.top + ((maxValue - value) / range) * chartHeight;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  };
  const line = (key) => bands.map((band, index) => pointFor(band[key], index)).join(' ');
  const bandArea = [
    ...bands.map((band, index) => pointFor(band.p90, index)),
    ...[...bands].reverse().map((band, index) => pointFor(band.p10, bands.length - index - 1)),
  ].join(' ');

  return (
    <div className="projection-chart-wrap">
      <svg
        className="projection-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Monte Carlo 10th to 90th percentile portfolio value projection"
        preserveAspectRatio="none"
      >
        <polygon points={bandArea} className="projection-range" />
        <polyline points={line('p10')} className="projection-line projection-p10" />
        <polyline points={line('p50')} className="projection-line projection-p50" />
        <polyline points={line('p90')} className="projection-line projection-p90" />
      </svg>
    </div>
  );
}

export default function PortfolioRisk({
  portfolioValue = 100000,
  positions = SAMPLE_POSITIONS,
}) {
  const [horizonMonths, setHorizonMonths] = useState(6);
  const sampleReturns = [0.012, -0.005, 0.018, -0.010, 0.008, 0.015, -0.003, 0.022];
  const benchmarkReturns = [0.008, -0.002, 0.012, -0.008, 0.005, 0.010, -0.001, 0.015];

  const sharpe = calculateSharpeRatio(sampleReturns);
  const beta = calculateBeta(sampleReturns, benchmarkReturns);
  const var95 = calculateValueAtRisk(portfolioValue, sampleReturns);
  const stressScenarios = useMemo(
    () => calculateStressTest(portfolioValue, positions),
    [portfolioValue, positions],
  );
  const projection = useMemo(
    () => calculateMonteCarloProjection(portfolioValue, positions, {
      horizonMonths,
      numPaths: 750,
      seed: 42,
    }),
    [portfolioValue, positions, horizonMonths],
  );

  return (
    <section className="portfolio-risk">
      <h2>Portfolio Risk &amp; Volatility Analytics</h2>
      <div className="risk-metrics-grid">
        <article className="risk-metric-card">
          <small>Sharpe Ratio (Risk-Adjusted Return)</small>
          <strong className={sharpe >= 1 ? 'risk-positive' : 'risk-warning'}>{sharpe}</strong>
        </article>
        <article className="risk-metric-card">
          <small>Portfolio Beta (vs. S&amp;P 500)</small>
          <strong>{beta}</strong>
        </article>
        <article className="risk-metric-card">
          <small>1-Day Value at Risk (95% Confidence)</small>
          <strong className="risk-negative">-{formatCurrency(var95)}</strong>
        </article>
      </div>

      <section className="risk-panel">
        <div className="risk-panel-heading">
          <div>
            <h3>Historical Stress Scenarios</h3>
            <p>Estimated impact from the supplied portfolio weights, betas, and volatilities.</p>
          </div>
          <span className="risk-value-chip">Portfolio {formatCurrency(portfolioValue)}</span>
        </div>
        <div className="risk-table-wrap">
          <table className="stress-table">
            <thead>
              <tr><th>Scenario</th><th>Estimated Drawdown</th><th>Estimated Loss</th><th>Stressed Value</th></tr>
            </thead>
            <tbody>
              {stressScenarios.map((scenario) => (
                <tr key={scenario.id}>
                  <td>{scenario.name}</td>
                  <td className={scenario.drawdownPercent > 0 ? 'risk-negative' : ''}>
                    {scenario.drawdownPercent > 0 ? '-' : ''}{scenario.drawdownPercent.toFixed(2)}%
                  </td>
                  <td>{formatCurrency(scenario.estimatedLoss)}</td>
                  <td>{formatCurrency(scenario.stressedValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="risk-footnote">Scenario shocks are sensitivity estimates, not historical portfolio returns or forecasts.</p>
      </section>

      <section className="risk-panel monte-carlo-panel">
        <div className="risk-panel-heading">
          <div>
            <h3>Monte Carlo Projection</h3>
            <p>750 seeded paths; the shaded area shows the 10th–90th percentile range.</p>
          </div>
          <label className="horizon-select">
            <span>Horizon</span>
            <select value={horizonMonths} onChange={(event) => setHorizonMonths(Number(event.target.value))}>
              <option value={6}>6 months</option>
              <option value={12}>1 year</option>
            </select>
          </label>
        </div>

        <div className="projection-percentiles">
          <article className="percentile-card percentile-low">
            <small>10th Percentile</small>
            <strong>{formatCurrency(projection.terminalValues.p10)}</strong>
          </article>
          <article className="percentile-card percentile-mid">
            <small>Median (50th)</small>
            <strong>{formatCurrency(projection.terminalValues.p50)}</strong>
          </article>
          <article className="percentile-card percentile-high">
            <small>90th Percentile</small>
            <strong>{formatCurrency(projection.terminalValues.p90)}</strong>
          </article>
        </div>

        <ProjectionChart bands={projection.percentileBands} />
        <div className="projection-legend">
          <span><i className="legend-p10" />10th percentile</span>
          <span><i className="legend-p50" />Median path</span>
          <span><i className="legend-p90" />90th percentile</span>
          <span className="projection-assumptions">
            Assumed annual return {projection.annualExpectedReturn.toFixed(1)}% · volatility {projection.annualVolatility.toFixed(1)}%
          </span>
        </div>
      </section>

      <p className="risk-demo-note">
        {positions === SAMPLE_POSITIONS
          ? 'Illustrative portfolio inputs are shown; pass current positions with decimal weights, beta, and annualized volatility (e.g. 0.18) to personalize these estimates.'
          : 'Projection and stress estimates use the supplied portfolio positions.'}
      </p>
    </section>
  );
}
