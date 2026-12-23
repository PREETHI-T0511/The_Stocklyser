import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  createChart,
  ColorType,
  CrosshairMode,
  CandlestickSeries,
  LineSeries,
  HistogramSeries,
} from 'lightweight-charts';
import { fetchApi } from './api.js';
import {
  calculateSMA,
  calculateEMA,
  calculateRSI,
  calculateBollingerBands,
  calculateMACD,
} from './indicators.js';
import './stockDashboard.css';

const WATCHLIST_SYMBOLS = ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'SPY'];

const TIMEFRAMES = [
  { label: '1D', range: '1d', interval: '5m' },
  { label: '5D', range: '5d', interval: '15m' },
  { label: '1M', range: '1mo', interval: '1d' },
  { label: '6M', range: '6mo', interval: '1d' },
  { label: '1Y', range: '1y', interval: '1d' },
  { label: '5Y', range: '5y', interval: '1wk' },
];

function addCandlestickSeries(chart, options) {
  if (typeof chart.addCandlestickSeries === 'function') {
    return chart.addCandlestickSeries(options);
  }
  if (typeof chart.addSeries === 'function') {
    return chart.addSeries(CandlestickSeries, options);
  }
  throw new Error('The chart does not support candlestick series');
}

function addLineSeries(chart, options) {
  if (typeof chart.addLineSeries === 'function') {
    return chart.addLineSeries(options);
  }
  if (typeof chart.addSeries === 'function') {
    return chart.addSeries(LineSeries, options);
  }
  throw new Error('The chart does not support line series');
}

function addHistogramSeries(chart, options) {
  if (typeof chart.addHistogramSeries === 'function') {
    return chart.addHistogramSeries(options);
  }
  if (typeof chart.addSeries === 'function') {
    return chart.addSeries(HistogramSeries, options);
  }
  throw new Error('The chart does not support histogram series');
}

export default function StockDashboard() {
  const [searchParams] = useSearchParams();
  const [symbol, setSymbol] = useState(
    () => searchParams.get('symbol')?.trim().toUpperCase() || 'AAPL',
  );
  const [timeframe, setTimeframe] = useState(TIMEFRAMES[2]); // Default 1M
  const [chartType, setChartType] = useState('candlestick'); // 'candlestick' | 'line'

  // Indicator Toggles
  const [showSMA20, setShowSMA20] = useState(true);
  const [showSMA50, setShowSMA50] = useState(false);
  const [showSMA200, setShowSMA200] = useState(false);
  const [showEMA20, setShowEMA20] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showRSI, setShowRSI] = useState(false);
  const [showMACD, setShowMACD] = useState(false);
  const [watchlistQuotes, setWatchlistQuotes] = useState([]);

  // Data States
  const [chartData, setChartData] = useState(null);
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [crosshairData, setCrosshairData] = useState(null);

  // Chart DOM Refs
  const chartContainerRef = useRef(null);
  const rsiContainerRef = useRef(null);
  const macdContainerRef = useRef(null);
  const chartInstanceRef = useRef(null);
  const rsiChartInstanceRef = useRef(null);
  const macdChartInstanceRef = useRef(null);

  // Fetch Chart & Quote Data
  const fetchData = async (sym, tf) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchApi(
        `/api/market/chart/${encodeURIComponent(sym)}?range=${encodeURIComponent(tf.range)}&interval=${encodeURIComponent(tf.interval)}`
      );
      setChartData(data);
      setQuote(data.meta);
    } catch (err) {
      console.error('Error fetching stock data:', err);
      setError(err.message || 'Failed to retrieve market data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(symbol, timeframe);
  }, [symbol, timeframe]);

  useEffect(() => {
    const requestedSymbol = searchParams.get('symbol')?.trim().toUpperCase();
    if (requestedSymbol) setSymbol(requestedSymbol);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const loadWatchlist = async () => {
      const results = await Promise.allSettled(WATCHLIST_SYMBOLS.map(async (watchSymbol) => {
        const data = await fetchApi(
          `/api/market/chart/${encodeURIComponent(watchSymbol)}?range=1d&interval=5m`,
        );
        return { symbol: watchSymbol, ...data.meta };
      }));
      if (active) {
        setWatchlistQuotes(results
          .filter((result) => result.status === 'fulfilled')
          .map((result) => result.value));
      }
    };

    loadWatchlist();
    const intervalId = setInterval(loadWatchlist, 60000);
    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, []);

  // Main Chart Rendering Effect
  useEffect(() => {
    if (!chartContainerRef.current || !chartData?.candles || chartData.candles.length === 0) {
      return;
    }

    // Clean up previous instance
    if (chartInstanceRef.current) {
      chartInstanceRef.current.remove();
      chartInstanceRef.current = null;
    }

    const container = chartContainerRef.current;
    const chart = createChart(container, {
      width: container.clientWidth,
      height: 520,
      layout: {
        background: { type: ColorType.Solid, color: '#080909' },
        textColor: '#9ca3af',
        fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
      },
      grid: {
        vertLines: { color: '#1e2421' },
        horzLines: { color: '#1e2421' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      rightPriceScale: {
        borderColor: '#3a141c',
      },
      timeScale: {
        borderColor: '#3a141c',
        timeVisible: timeframe.interval.includes('m'),
        secondsVisible: false,
      },
    });

    chartInstanceRef.current = chart;

    // 1. Candlestick or Line Primary Series
    let mainSeries;
    if (chartType === 'candlestick') {
      mainSeries = addCandlestickSeries(chart, {
        upColor: '#22c55e',
        downColor: '#ef4444',
        borderUpColor: '#10b981',
        borderDownColor: '#ef4444',
        wickUpColor: '#10b981',
        wickDownColor: '#ef4444',
      });
      mainSeries.setData(chartData.candles);
    } else {
      mainSeries = addLineSeries(chart, {
        color: '#10b981',
        lineWidth: 2,
      });
      mainSeries.setData(
        chartData.candles.map(c => ({ time: c.time, value: c.close }))
      );
    }

    // 2. Volume Series Overlay at bottom
    if (showVolume) {
      const volumeSeries = addHistogramSeries(chart, {
        color: '#10b981',
        priceFormat: { type: 'volume' },
        priceScaleId: '', // overlay
      });
      volumeSeries.priceScale().applyOptions({
        scaleMargins: {
          top: 0.8,
          bottom: 0,
        },
      });
      volumeSeries.setData(
        chartData.candles.map(c => ({
          time: c.time,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(16, 185, 129, 0.45)' : 'rgba(239, 68, 68, 0.45)',
        }))
      );
    }

    // 3. Technical Indicator Overlays
    if (showSMA20) {
      const smaData = calculateSMA(chartData.candles, 20);
      if (smaData.length > 0) {
        const smaSeries = addLineSeries(chart, {
          color: '#10b981',
          lineWidth: 2,
          title: 'SMA 20',
        });
        smaSeries.setData(smaData);
      }
    }

    if (showSMA50) {
      const sma50Data = calculateSMA(chartData.candles, 50);
      if (sma50Data.length > 0) {
        const sma50Series = addLineSeries(chart, {
          color: '#22c55e',
          lineWidth: 2,
          title: 'SMA 50',
        });
        sma50Series.setData(sma50Data);
      }
    }

    if (showSMA200) {
      const sma200Data = calculateSMA(chartData.candles, 200);
      if (sma200Data.length > 0) {
        const sma200Series = addLineSeries(chart, {
          color: '#f87171',
          lineWidth: 2,
          title: 'SMA 200',
        });
        sma200Series.setData(sma200Data);
      }
    }

    if (showEMA20) {
      const emaData = calculateEMA(chartData.candles, 20);
      if (emaData.length > 0) {
        const emaSeries = addLineSeries(chart, {
          color: '#6ee7b7',
          lineWidth: 2,
          title: 'EMA 20',
        });
        emaSeries.setData(emaData);
      }
    }

    if (showBollinger) {
      const bb = calculateBollingerBands(chartData.candles, 20, 2);
      if (bb.middle.length > 0) {
        const upperSeries = addLineSeries(chart, { color: '#7a1c2e', lineWidth: 1, title: 'BB Upper' });
        const midSeries = addLineSeries(chart, { color: '#9ca3af', lineWidth: 1, lineStyle: 2, title: 'BB Mid' });
        const lowerSeries = addLineSeries(chart, { color: '#7a1c2e', lineWidth: 1, title: 'BB Lower' });

        upperSeries.setData(bb.upper);
        midSeries.setData(bb.middle);
        lowerSeries.setData(bb.lower);
      }
    }

    // Crosshair handler
    chart.subscribeCrosshairMove(param => {
      if (!param.time || !param.seriesData.get(mainSeries)) {
        setCrosshairData(null);
        return;
      }
      const dataPoint = param.seriesData.get(mainSeries);
      setCrosshairData(dataPoint);
    });

    chart.timeScale().fitContent();

    // Resize Observer for fluid responsiveness
    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (chartInstanceRef.current) {
        chartInstanceRef.current.remove();
        chartInstanceRef.current = null;
      }
    };
  }, [chartData, chartType, showVolume, showSMA20, showSMA50, showSMA200, showEMA20, showBollinger]);

  // RSI Sub-Chart Rendering Effect
  useEffect(() => {
    if (!showRSI || !rsiContainerRef.current || !chartData?.candles) {
      if (rsiChartInstanceRef.current) {
        rsiChartInstanceRef.current.remove();
        rsiChartInstanceRef.current = null;
      }
      return;
    }

    const container = rsiContainerRef.current;
    if (rsiChartInstanceRef.current) {
      rsiChartInstanceRef.current.remove();
    }

    const rsiChart = createChart(container, {
      width: container.clientWidth,
      height: 160,
      layout: {
        background: { type: ColorType.Solid, color: '#080909' },
        textColor: '#9ca3af',
        fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
      },
      grid: {
        vertLines: { color: '#1e2421' },
        horzLines: { color: '#1e2421' },
      },
      rightPriceScale: {
        borderColor: '#3a141c',
        autoScale: false,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderColor: '#3a141c',
        visible: false,
      },
    });

    rsiChartInstanceRef.current = rsiChart;

    const rsiSeries = addLineSeries(rsiChart, {
      color: '#10b981',
      lineWidth: 2,
      title: 'RSI (14)',
    });

    const rsiData = calculateRSI(chartData.candles, 14);
    rsiSeries.setData(rsiData);

    // Overbought (70) and Oversold (30) reference lines
    if (rsiData.length > 0) {
      const line70 = addLineSeries(rsiChart, { color: 'rgba(122, 28, 46, 0.8)', lineWidth: 1, lineStyle: 2 });
      const line30 = addLineSeries(rsiChart, { color: 'rgba(16, 185, 129, 0.65)', lineWidth: 1, lineStyle: 2 });
      line70.setData(rsiData.map(d => ({ time: d.time, value: 70 })));
      line30.setData(rsiData.map(d => ({ time: d.time, value: 30 })));
    }

    rsiChart.timeScale().fitContent();

    const handleRsiResize = () => {
      if (rsiContainerRef.current) {
        rsiChart.applyOptions({ width: rsiContainerRef.current.clientWidth });
      }
    };
    window.addEventListener('resize', handleRsiResize);

    return () => {
      window.removeEventListener('resize', handleRsiResize);
      if (rsiChartInstanceRef.current) {
        rsiChartInstanceRef.current.remove();
        rsiChartInstanceRef.current = null;
      }
    };
  }, [showRSI, chartData]);

  useEffect(() => {
    if (!showMACD || !macdContainerRef.current || !chartData?.candles) {
      if (macdChartInstanceRef.current) {
        macdChartInstanceRef.current.remove();
        macdChartInstanceRef.current = null;
      }
      return;
    }

    const container = macdContainerRef.current;
    if (macdChartInstanceRef.current) macdChartInstanceRef.current.remove();

    const macdChart = createChart(container, {
      width: container.clientWidth,
      height: 145,
      layout: {
        background: { type: ColorType.Solid, color: '#080909' },
        textColor: '#9ca3af',
        fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
      },
      grid: {
        vertLines: { color: '#1e2421' },
        horzLines: { color: '#1e2421' },
      },
      rightPriceScale: { borderColor: '#3a141c' },
      timeScale: { borderColor: '#3a141c', visible: false },
    });

    macdChartInstanceRef.current = macdChart;
    const macdData = calculateMACD(chartData.candles);
    const histogram = addHistogramSeries(macdChart, { priceFormat: { type: 'price', precision: 2 } });
    const macdLine = addLineSeries(macdChart, { color: '#10b981', lineWidth: 1, title: 'MACD' });
    const signalLine = addLineSeries(macdChart, { color: '#f87171', lineWidth: 1, title: 'Signal' });
    histogram.setData(macdData.map((item) => ({
      time: item.time,
      value: item.histogram,
      color: item.histogram >= 0 ? '#22c55e' : '#ef4444',
    })));
    macdLine.setData(macdData.map((item) => ({ time: item.time, value: item.macd })));
    signalLine.setData(macdData.map((item) => ({ time: item.time, value: item.signal })));
    macdChart.timeScale().fitContent();

    const handleMacdResize = () => {
      if (macdContainerRef.current) {
        macdChart.applyOptions({ width: macdContainerRef.current.clientWidth });
      }
    };
    window.addEventListener('resize', handleMacdResize);
    return () => {
      window.removeEventListener('resize', handleMacdResize);
      if (macdChartInstanceRef.current) {
        macdChartInstanceRef.current.remove();
        macdChartInstanceRef.current = null;
      }
    };
  }, [showMACD, chartData]);

  const formatNumber = num => {
    if (num == null || isNaN(num)) return '-';
    if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
    if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
    if (num >= 1e6) return `${(num / 1e6).toFixed(2)}M`;
    return num.toLocaleString();
  };

  return (
    <div className="stock-dashboard-container">
      {(error || chartData?.stale) && (
        <div className={`dashboard-alert ${error ? 'dashboard-alert-error' : ''}`} role="status">
          {error
            ? <><span>{error}</span><button type="button" onClick={() => fetchData(symbol, timeframe)}>Retry</button></>
            : `Showing cached market data from ${new Date(chartData.cachedAt).toLocaleString()}.`}
        </div>
      )}

      <div className="dashboard-layout">
        <main className="dashboard-main-column">
          {quote && (
            <section className="quote-card">
              <div className="quote-header">
                <div className="ticker-identity">
                  <h1>
                    {quote.symbol}
                    <span className="ticker-badge">{quote.exchange}</span>
                  </h1>
                  <div className="ticker-company">{quote.name}</div>
                </div>
                <div className="price-display">
                  <h2 className="current-price">${Number(quote.price || 0).toFixed(2)}</h2>
                  <div className={`price-change ${(quote.change ?? 0) >= 0 ? 'positive' : 'negative'}`}>
                    {(quote.change ?? 0) >= 0 ? '+' : ''}{Number(quote.change || 0).toFixed(2)}
                    {' '}({Number(quote.changePercent || 0).toFixed(2)}%)
                  </div>
                </div>
              </div>
              <div className="metrics-grid">
                <div className="metric-item">
                  <span className="metric-label">Previous Close</span>
                  <span className="metric-value">${Number(quote.previousClose || 0).toFixed(2)}</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">Day Range</span>
                  <span className="metric-value">${Number(quote.dayLow || 0).toFixed(2)} – ${Number(quote.dayHigh || 0).toFixed(2)}</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">52-Week Range</span>
                  <span className="metric-value">${Number(quote.fiftyTwoWeekLow || 0).toFixed(2)} – ${Number(quote.fiftyTwoWeekHigh || 0).toFixed(2)}</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">Volume</span>
                  <span className="metric-value">{formatNumber(quote.volume)}</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">Feed</span>
                  <span className="metric-value data-feed-value">Live / delayed</span>
                </div>
              </div>
            </section>
          )}

          <section className="chart-panel">
            <div className="chart-controls-bar">
              <div className="controls-group timeframe-controls" aria-label="Chart timeframe">
                {TIMEFRAMES.map((tf) => (
                  <button
                    type="button"
                    key={tf.label}
                    className={`btn-toggle ${timeframe.label === tf.label ? 'active' : ''}`}
                    aria-pressed={timeframe.label === tf.label}
                    onClick={() => setTimeframe(tf)}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              <div className="controls-group chart-type-controls" aria-label="Chart type">
                <button
                  type="button"
                  className={`btn-toggle ${chartType === 'candlestick' ? 'active' : ''}`}
                  aria-pressed={chartType === 'candlestick'}
                  onClick={() => setChartType('candlestick')}
                >
                  Candlesticks
                </button>
                <button
                  type="button"
                  className={`btn-toggle ${chartType === 'line' ? 'active' : ''}`}
                  aria-pressed={chartType === 'line'}
                  onClick={() => setChartType('line')}
                >
                  Line
                </button>
              </div>

              <div className="controls-group indicator-controls">
                <label className={`indicator-checkbox ${showVolume ? 'checked' : ''}`}>
                  <input type="checkbox" checked={showVolume} onChange={(event) => setShowVolume(event.target.checked)} />
                  Volume
                </label>
                <label className={`indicator-checkbox ${showSMA20 ? 'checked' : ''}`}>
                  <input type="checkbox" checked={showSMA20} onChange={(event) => setShowSMA20(event.target.checked)} />
                  <span className="indicator-badge-dot indicator-emerald" />SMA 20
                </label>
                <label className={`indicator-checkbox ${showSMA50 ? 'checked' : ''}`}>
                  <input type="checkbox" checked={showSMA50} onChange={(event) => setShowSMA50(event.target.checked)} />
                  <span className="indicator-badge-dot indicator-green" />SMA 50
                </label>
                <label className={`indicator-checkbox ${showSMA200 ? 'checked' : ''}`}>
                  <input type="checkbox" checked={showSMA200} onChange={(event) => setShowSMA200(event.target.checked)} />
                  <span className="indicator-badge-dot indicator-crimson" />SMA 200
                </label>
                <label className={`indicator-checkbox ${showEMA20 ? 'checked' : ''}`}>
                  <input type="checkbox" checked={showEMA20} onChange={(event) => setShowEMA20(event.target.checked)} />
                  <span className="indicator-badge-dot indicator-emerald-soft" />EMA 20
                </label>
                <label className={`indicator-checkbox ${showBollinger ? 'checked' : ''}`}>
                  <input type="checkbox" checked={showBollinger} onChange={(event) => setShowBollinger(event.target.checked)} />
                  <span className="indicator-badge-dot indicator-maroon" />Bollinger (20,2)
                </label>
                <label className={`indicator-checkbox ${showRSI ? 'checked' : ''}`}>
                  <input type="checkbox" checked={showRSI} onChange={(event) => setShowRSI(event.target.checked)} />
                  RSI (14)
                </label>
                <label className={`indicator-checkbox ${showMACD ? 'checked' : ''}`}>
                  <input type="checkbox" checked={showMACD} onChange={(event) => setShowMACD(event.target.checked)} />
                  MACD
                </label>
              </div>
            </div>

            <div className="chart-wrapper-card">
              {loading && (
                <div className="loading-skeleton-container">
                  <div className="loading-spinner" />
                  <p>Loading market data for {symbol}...</p>
                </div>
              )}
              {crosshairData && (
                <div className="chart-legend-overlay">
                  {crosshairData.open !== undefined ? (
                    <>
                      <span>O <b>${crosshairData.open?.toFixed(2)}</b></span>
                      <span>H <b>${crosshairData.high?.toFixed(2)}</b></span>
                      <span>L <b>${crosshairData.low?.toFixed(2)}</b></span>
                      <span>C <b>${crosshairData.close?.toFixed(2)}</b></span>
                    </>
                  ) : <span>Close <b>${crosshairData.value?.toFixed(2)}</b></span>}
                </div>
              )}
              <div
                ref={chartContainerRef}
                className="chart-canvas-container"
                style={{ display: loading ? 'none' : 'block' }}
              />
              {showRSI && !loading && (
                <section className="indicator-subpanel">
                  <h3>RSI (14)</h3>
                  <div ref={rsiContainerRef} className="rsi-canvas-container" />
                </section>
              )}
              {showMACD && !loading && (
                <section className="indicator-subpanel">
                  <h3>MACD (12, 26, 9)</h3>
                  <div ref={macdContainerRef} className="macd-canvas-container" />
                </section>
              )}
            </div>
          </section>

          <div className="disclaimer-card">
            <span className="disclaimer-label">DATA NOTE</span>
            <div>
              Yahoo Finance market data may be delayed up to 15 minutes. Charts and indicators are for research and educational purposes only and do not constitute investment advice.
            </div>
          </div>
        </main>

        <aside className="watchlist-card">
          <div className="watchlist-heading">
            <h2>WATCHLIST</h2>
            <span>{watchlistQuotes.length} symbols</span>
          </div>
          <table className="watchlist-table">
            <thead>
              <tr><th>Symbol</th><th>Last</th><th>Change %</th><th>Change $</th></tr>
            </thead>
            <tbody>
              {WATCHLIST_SYMBOLS.map((watchSymbol) => {
                const item = watchlistQuotes.find((entry) => entry.symbol === watchSymbol);
                const positive = (item?.change ?? 0) >= 0;
                return (
                  <tr
                    key={watchSymbol}
                    className={symbol === watchSymbol ? 'selected' : ''}
                    onClick={() => setSymbol(watchSymbol)}
                  >
                    <td>{watchSymbol}</td>
                    <td>{item ? `$${Number(item.price || 0).toFixed(2)}` : '—'}</td>
                    <td className={item ? (positive ? 'positive' : 'negative') : ''}>
                      {item ? `${positive ? '+' : ''}${Number(item.changePercent || 0).toFixed(2)}%` : '—'}
                    </td>
                    <td className={item ? (positive ? 'positive' : 'negative') : ''}>
                      {item ? `${positive ? '+' : ''}${Number(item.change || 0).toFixed(2)}` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="watchlist-footnote">Select a symbol to load its chart.</p>
        </aside>
      </div>
    </div>
  );
}
