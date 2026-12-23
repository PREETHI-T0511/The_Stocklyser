import React, { useEffect, useRef, useState } from 'react';
import { fetchApi } from './api.js';
import { useAuth } from './AuthContext';
import {
  createEmptyScreenerState,
  evaluateAlerts,
  filterStocks,
  normalizeScreenerState,
} from './screenerService';

const GUEST_SCREENER_KEY = 'stocklyser.screener.guest';
const GUEST_USER_ID = 'guest';

const SAMPLE_UNIVERSE = [
  { symbol: 'AAPL', name: 'Apple Inc.', sector: 'Technology', peRatio: 28.5, marketCap: 2800, rsi: 58.4, price: 175.5 },
  { symbol: 'MSFT', name: 'Microsoft Corp.', sector: 'Technology', peRatio: 32.1, marketCap: 2500, rsi: 42.1, price: 330.2 },
  { symbol: 'JPM', name: 'JPMorgan Chase', sector: 'Financials', peRatio: 11.4, marketCap: 450, rsi: 28.6, price: 145.0 },
  { symbol: 'XOM', name: 'Exxon Mobil', sector: 'Energy', peRatio: 9.8, marketCap: 400, rsi: 72.3, price: 108.4 },
];

export default function Screener() {
  const { user, isLoading: authLoading } = useAuth();
  const [maxPE, setMaxPE] = useState(30);
  const [sector, setSector] = useState('ALL');
  const [alerts, setAlerts] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [watchlistInput, setWatchlistInput] = useState('');
  const [alertSymbol, setAlertSymbol] = useState('AAPL');
  const [alertCondition, setAlertCondition] = useState('ABOVE');
  const [alertTarget, setAlertTarget] = useState('');
  const [version, setVersion] = useState(0);
  const [loadedUserId, setLoadedUserId] = useState(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);
  const activeUserIdRef = useRef(user?.id || GUEST_USER_ID);
  activeUserIdRef.current = user?.id || GUEST_USER_ID;

  useEffect(() => {
    let active = true;
    const userId = user?.id || GUEST_USER_ID;
    setIsHydrated(false);
    setLoadedUserId(null);
    setError('');

    if (authLoading) return () => { active = false; };

    async function hydrateScreener() {
      try {
        let state;
        let nextVersion = 0;
        if (user) {
          const result = await fetchApi('/api/screener/state');
          state = normalizeScreenerState(result.state);
          nextVersion = result.version;
        } else {
          const saved = localStorage.getItem(GUEST_SCREENER_KEY);
          state = saved
            ? normalizeScreenerState(JSON.parse(saved))
            : createEmptyScreenerState();
        }

        if (!active) return;
        setAlerts(state.alerts);
        setWatchlist(state.watchlist);
        setVersion(nextVersion);
        setLoadedUserId(userId);
        setIsHydrated(true);
      } catch (loadError) {
        if (active) setError(`Could not load screener state: ${loadError.message}`);
      }
    }

    hydrateScreener();
    return () => { active = false; };
  }, [user?.id, authLoading]);

  const persistState = async (nextState) => {
    const userId = user?.id || GUEST_USER_ID;
    if (!isHydrated || loadedUserId !== userId) {
      setError('Screener is still loading. Please try again.');
      return false;
    }
    if (savingRef.current) return false;

    try {
      const state = normalizeScreenerState(nextState);
      if (!user) {
        localStorage.setItem(GUEST_SCREENER_KEY, JSON.stringify(state));
        setAlerts(state.alerts);
        setWatchlist(state.watchlist);
        setError('');
        return activeUserIdRef.current === userId;
      }

      savingRef.current = true;
      setIsSaving(true);
      const saved = await fetchApi('/api/screener/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version, state }),
      });
      if (activeUserIdRef.current === userId) {
        setAlerts(saved.state.alerts);
        setWatchlist(saved.state.watchlist);
        setVersion(saved.version);
        setError('');
      }
      return activeUserIdRef.current === userId;
    } catch (saveError) {
      if (activeUserIdRef.current === userId && saveError.status === 409 && user) {
        try {
          const latest = await fetchApi('/api/screener/state');
          const state = normalizeScreenerState(latest.state);
          setAlerts(state.alerts);
          setWatchlist(state.watchlist);
          setVersion(latest.version);
          setError('Screener state changed elsewhere. It has been reloaded; please retry.');
        } catch (reloadError) {
          setError(`Screener state changed elsewhere and could not be reloaded: ${reloadError.message}`);
        }
      } else {
        setError(saveError.message);
      }
      return false;
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const addWatchlistSymbol = async (event) => {
    event.preventDefault();
    const symbol = watchlistInput.trim().toUpperCase();
    if (!symbol || watchlist.includes(symbol)) return;
    try {
      normalizeScreenerState({ alerts, watchlist: [...watchlist, symbol] });
      if (await persistState({ alerts, watchlist: [...watchlist, symbol] })) {
        setWatchlistInput('');
      }
    } catch (validationError) {
      setError(validationError.message);
    }
  };

  const addAlert = async (event) => {
    event.preventDefault();
    const targetPrice = Number(alertTarget);
    const alert = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      symbol: alertSymbol.trim().toUpperCase(),
      condition: alertCondition,
      targetPrice,
    };
    try {
      normalizeScreenerState({ alerts: [...alerts, alert], watchlist });
      if (await persistState({ alerts: [...alerts, alert], watchlist })) {
        setAlertTarget('');
      }
    } catch (validationError) {
      setError(validationError.message);
    }
  };

  const filtered = filterStocks(SAMPLE_UNIVERSE, { maxPE, sector });
  const evaluatedAlerts = evaluateAlerts(alerts, { JPM: 145.0, AAPL: 175.5 });

  return (
    <div style={{ padding: '20px', backgroundColor: '#181b2a', color: '#fff', borderRadius: '8px' }}>
      <h2>Stock Screener &amp; Alert Manager</h2>
      {(!isHydrated || authLoading) && <p aria-live="polite">Loading saved screener state…</p>}
      {!authLoading && !user && <p>Guest mode: watchlist and alerts are saved only in this browser.</p>}
      {isSaving && <p aria-live="polite">Saving screener state…</p>}
      {error && <div role="alert" style={{ color: '#ff8d72', marginBottom: '12px' }}>{error}</div>}

      <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', backgroundColor: '#22273b', padding: '15px', borderRadius: '6px' }}>
        <label>
          Max P/E:
          <input type="number" value={maxPE} onChange={(event) => setMaxPE(event.target.value)} style={{ marginLeft: '8px', width: '70px', padding: '4px' }} />
        </label>
        <label>
          Sector:
          <select value={sector} onChange={(event) => setSector(event.target.value)} style={{ marginLeft: '8px', padding: '4px' }}>
            <option value="ALL">All Sectors</option>
            <option value="Technology">Technology</option>
            <option value="Financials">Financials</option>
            <option value="Energy">Energy</option>
          </select>
        </label>
      </div>

      <h3>Filtered Universe ({filtered.length} matches)</h3>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '25px' }}>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '1px solid #444' }}>
            <th>Symbol</th><th>Name</th><th>Sector</th><th>P/E</th><th>Market Cap ($B)</th><th>RSI</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((stock) => (
            <tr key={stock.symbol} style={{ borderBottom: '1px solid #333' }}>
              <td>{stock.symbol}</td><td>{stock.name}</td><td>{stock.sector}</td><td>{stock.peRatio}</td><td>${stock.marketCap}B</td><td>{stock.rsi}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Watchlist</h3>
      <form onSubmit={addWatchlistSymbol} style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <input aria-label="Watchlist symbol" value={watchlistInput} onChange={(event) => setWatchlistInput(event.target.value)} placeholder="Ticker symbol" />
        <button type="submit" disabled={!isHydrated || isSaving}>Add symbol</button>
      </form>
      {watchlist.map((symbol) => (
        <div key={symbol} style={{ marginBottom: '6px' }}>
          {symbol}{' '}
          <button type="button" disabled={!isHydrated || isSaving} onClick={() => persistState({
            alerts,
            watchlist: watchlist.filter((item) => item !== symbol),
          })}>
            Remove
          </button>
        </div>
      ))}

      <h3>Price Alerts</h3>
      <form onSubmit={addAlert} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <input aria-label="Alert symbol" value={alertSymbol} onChange={(event) => setAlertSymbol(event.target.value.toUpperCase())} placeholder="Ticker" required />
        <select aria-label="Alert condition" value={alertCondition} onChange={(event) => setAlertCondition(event.target.value)}>
          <option value="ABOVE">Above</option>
          <option value="BELOW">Below</option>
        </select>
        <input aria-label="Alert target price" type="number" min="0.01" step="0.01" value={alertTarget} onChange={(event) => setAlertTarget(event.target.value)} placeholder="Target price" required />
        <button type="submit" disabled={!isHydrated || isSaving}>Add alert</button>
      </form>
      {evaluatedAlerts.map((alert) => (
        <div key={alert.id} style={{ padding: '10px', backgroundColor: alert.triggered ? '#4a1525' : '#1d2238', borderRadius: '4px', marginBottom: '8px' }}>
          <strong>{alert.symbol}</strong> when price is {alert.condition} ${alert.targetPrice} | Current: ${alert.currentPrice}
          {alert.triggered && <span style={{ color: '#ff4d6d', marginLeft: '10px', fontWeight: 'bold' }}>[ALERT TRIGGERED]</span>}
          <button
            type="button"
            disabled={!isHydrated || isSaving}
            onClick={() => persistState({ alerts: alerts.filter((item) => item.id !== alert.id), watchlist })}
            style={{ marginLeft: '10px' }}
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
