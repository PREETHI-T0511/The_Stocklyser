import React, { useState } from 'react';
import { fetchApi } from './api.js';
import './backtester.css';

function formatCurrency(value) {
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPercent(value) {
  return value == null ? '—' : `${Number(value).toFixed(2)}%`;
}

function EquityChart({ results }) {
  const curve = results.equityCurve;
  if (!curve.length) return null;

  const width = 960;
  const height = 340;
  const padding = { top: 20, right: 24, bottom: 28, left: 24 };
  const values = curve.flatMap((point) => [point.portfolioValue, point.benchmarkValue]);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const valueRange = maxValue - minValue || 1;
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const toPoints = (key) => curve.map((point, index) => {
    const x = padding.left + (curve.length < 2 ? 0 : (index / (curve.length - 1)) * innerWidth);
    const y = padding.top + ((maxValue - point[key]) / valueRange) * innerHeight;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');

  return (
    <div className="chart-card">
      <h3>Equity Curve — Strategy vs. Buy &amp; Hold</h3>
      <div className="chart-legend">
        <span className="legend-item"><span className="legend-dot" style={{ background: '#3b82f6' }} />{results.strategyName}</span>
        <span className="legend-item"><span className="legend-dot" style={{ background: '#f59e0b' }} />Buy &amp; Hold</span>
      </div>
      <div className="equity-chart-wrapper">
        <svg
          className="equity-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${results.strategyName} and buy-and-hold equity curves`}
          preserveAspectRatio="none"
        >
          {[0, 1, 2, 3, 4].map((step) => {
            const y = padding.top + (step / 4) * innerHeight;
            return <line key={step} x1={padding.left} x2={width - padding.right} y1={y} y2={y} className="chart-grid-line" />;
          })}
          <polyline points={toPoints('benchmarkValue')} className="benchmark-line" />
          <polyline points={toPoints('portfolioValue')} className="strategy-line" />
        </svg>
      </div>
      <div className="chart-dates">
        <span>{curve[0].time}</span>
        <span>{curve[curve.length - 1].time}</span>
      </div>
    </div>
  );
}

function Metric({ label, value, sub, positive }) {
  const tone = positive === undefined ? 'neutral' : positive ? 'positive' : 'negative';
  return (
    <div className="kpi-card">
      <div className="kpi-label">{label}</div>
      <div className={`kpi-value ${tone}`}>{value}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}

export default function Backtester() {
  const [strategy, setStrategy] = useState('sma');
  const [shortPeriod, setShortPeriod] = useState('5');
  const [longPeriod, setLongPeriod] = useState('20');
  const [rsiPeriod, setRsiPeriod] = useState('14');
  const [oversoldThreshold, setOversoldThreshold] = useState('30');
  const [overboughtThreshold, setOverboughtThreshold] = useState('70');
  const [fastPeriod, setFastPeriod] = useState('12');
  const [slowPeriod, setSlowPeriod] = useState('26');
  const [signalPeriod, setSignalPeriod] = useState('9');
  const [initialCapital, setInitialCapital] = useState('10000');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRunBacktest = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    const parameters = {
      strategy,
      initialCapital: Number(initialCapital),
    };
    if (strategy === 'sma') {
      parameters.shortPeriod = Number(shortPeriod);
      parameters.longPeriod = Number(longPeriod);
    } else if (strategy === 'rsi') {
      parameters.rsiPeriod = Number(rsiPeriod);
      parameters.oversoldThreshold = Number(oversoldThreshold);
      parameters.overboughtThreshold = Number(overboughtThreshold);
    } else {
      parameters.fastPeriod = Number(fastPeriod);
      parameters.slowPeriod = Number(slowPeriod);
      parameters.signalPeriod = Number(signalPeriod);
    }

    try {
      const data = await fetchApi('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parameters),
      });
      setResults(data);
    } catch (requestError) {
      console.error('Backtest request failed:', requestError);
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="backtester-page">
      <header className="backtester-header">
        <h1>Strategy Backtester</h1>
        <p className="subtitle">Compare strategy performance with a fee-adjusted buy-and-hold benchmark.</p>
        <div className="disclaimer-banner">
          Simulations use synthetic candles. Trades apply 0.10% commission and 0.05% slippage per execution.
        </div>
      </header>

      <form className="config-card" onSubmit={handleRunBacktest}>
        <h2>Simulation Settings</h2>
        <div className="config-grid">
          <div className="config-field">
            <label htmlFor="backtest-strategy">Strategy</label>
            <select id="backtest-strategy" value={strategy} onChange={(event) => setStrategy(event.target.value)}>
              <option value="sma">SMA Crossover</option>
              <option value="rsi">RSI Mean-Reversion</option>
              <option value="macd">MACD Crossover</option>
            </select>
          </div>
          <div className="config-field">
            <label htmlFor="backtest-capital">Starting Capital ($)</label>
            <input id="backtest-capital" type="number" min="1" step="100" value={initialCapital} onChange={(event) => setInitialCapital(event.target.value)} />
          </div>
        </div>

        <section className="strategy-params" aria-live="polite">
          <h3>{strategy === 'sma' ? 'SMA Parameters' : strategy === 'rsi' ? 'RSI Parameters' : 'MACD Parameters'}</h3>
          <div className="params-row">
            {strategy === 'sma' && (
              <>
                <div className="config-field">
                  <label htmlFor="sma-fast">Fast SMA Period</label>
                  <input id="sma-fast" type="number" min="1" value={shortPeriod} onChange={(event) => setShortPeriod(event.target.value)} />
                </div>
                <div className="config-field">
                  <label htmlFor="sma-slow">Slow SMA Period</label>
                  <input id="sma-slow" type="number" min="2" value={longPeriod} onChange={(event) => setLongPeriod(event.target.value)} />
                </div>
              </>
            )}
            {strategy === 'rsi' && (
              <>
                <div className="config-field">
                  <label htmlFor="rsi-period">RSI Period</label>
                  <input id="rsi-period" type="number" min="2" value={rsiPeriod} onChange={(event) => setRsiPeriod(event.target.value)} />
                </div>
                <div className="config-field">
                  <label htmlFor="rsi-oversold">Oversold Buy Threshold</label>
                  <input id="rsi-oversold" type="number" min="0" max="100" value={oversoldThreshold} onChange={(event) => setOversoldThreshold(event.target.value)} />
                </div>
                <div className="config-field">
                  <label htmlFor="rsi-overbought">Overbought Sell Threshold</label>
                  <input id="rsi-overbought" type="number" min="0" max="100" value={overboughtThreshold} onChange={(event) => setOverboughtThreshold(event.target.value)} />
                </div>
              </>
            )}
            {strategy === 'macd' && (
              <>
                <div className="config-field">
                  <label htmlFor="macd-fast">Fast EMA Period</label>
                  <input id="macd-fast" type="number" min="1" value={fastPeriod} onChange={(event) => setFastPeriod(event.target.value)} />
                </div>
                <div className="config-field">
                  <label htmlFor="macd-slow">Slow EMA Period</label>
                  <input id="macd-slow" type="number" min="2" value={slowPeriod} onChange={(event) => setSlowPeriod(event.target.value)} />
                </div>
                <div className="config-field">
                  <label htmlFor="macd-signal">Signal Period</label>
                  <input id="macd-signal" type="number" min="1" value={signalPeriod} onChange={(event) => setSignalPeriod(event.target.value)} />
                </div>
              </>
            )}
          </div>
        </section>

        <button className="run-btn" type="submit" disabled={loading}>
          {loading ? <><span className="spinner">↻</span> Running Simulation…</> : 'Run Backtest'}
        </button>
      </form>

      {error && <div role="alert" className="backtest-error">{error}</div>}

      {results && (
        <section className="results-section">
          <h2>{results.strategyName} Results</h2>
          <div className="benchmark-row">
            <article className="bench-card">
              <div className="label">{results.strategyName}</div>
              <div className="value">{formatPercent(results.totalReturnPercent)} return</div>
              <div className="sub">Max drawdown {formatPercent(results.maxDrawdownPercent)}</div>
              <div className="sub">Win rate {formatPercent(results.winRatePercent)} · {results.completedTrades} closed round trips · {results.totalTrades} executions</div>
            </article>
            <article className="bench-card">
              <div className="label">Buy &amp; Hold Benchmark</div>
              <div className="value">{formatPercent(results.benchmark.totalReturnPercent)} return</div>
              <div className="sub">Max drawdown {formatPercent(results.benchmark.maxDrawdownPercent)}</div>
              <div className="sub">Win rate N/A · {results.benchmark.totalTrades} buy execution · same dates, capital, fees, and slippage</div>
            </article>
          </div>

          <div className="kpi-grid">
            <Metric label="Strategy Final Value" value={`$${formatCurrency(results.finalValue)}`} />
            <Metric label="Benchmark Final Value" value={`$${formatCurrency(results.benchmark.finalValue)}`} />
            <Metric label="Strategy Win Rate" value={formatPercent(results.winRatePercent)} sub={`${results.completedTrades} completed round trips`} />
            <Metric label="Trade Executions" value={results.totalTrades} sub={`Benchmark: ${results.benchmark.totalTrades} buy`} />
          </div>

          <EquityChart results={results} />

          <div className="trades-card">
            <h3>Strategy Trades</h3>
            <div className="equity-chart-wrapper">
              <table className="trades-table">
                <thead>
                  <tr><th>Side</th><th>Date</th><th>Shares</th><th>Price</th><th>Fee</th><th>Realized P&amp;L</th></tr>
                </thead>
                <tbody>
                  {results.trades.length === 0 ? (
                    <tr><td className="no-trades" colSpan="6">No trades were generated for this date range and configuration.</td></tr>
                  ) : results.trades.map((trade, index) => (
                    <tr key={`${trade.date}-${trade.type}-${index}`}>
                      <td className={trade.type === 'BUY' ? 'trade-buy' : 'trade-sell'}>{trade.type}</td>
                      <td>{trade.date}</td>
                      <td>{trade.shares}</td>
                      <td>${formatCurrency(trade.price)}</td>
                      <td>${formatCurrency(trade.fee)}</td>
                      <td>{trade.realizedPnl == null ? '—' : `$${formatCurrency(trade.realizedPnl)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
