import React, { useEffect, useRef, useState } from 'react';
import { PaperAccount } from './paperTradingStore';
import { fetchApi } from './api.js';
import { useAuth } from './AuthContext';

const GUEST_ACCOUNT_KEY = 'stocklyser.paperTrading.guest';
const GUEST_USER_ID = 'guest';

export default function PaperTrading() {
  const { user, isLoading: authLoading } = useAuth();
  const [symbol, setSymbol] = useState('AAPL');
  const [shares, setShares] = useState(10);
  const [orderType, setOrderType] = useState('MARKET');
  const [side, setSide] = useState('BUY');
  const [limitPrice, setLimitPrice] = useState(180);
  const [currentPrice] = useState(175.50);
  const [account, setAccount] = useState(null);
  const [summary, setSummary] = useState(null);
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

    async function hydrateAccount() {
      try {
        let nextAccount;
        let nextVersion = 0;
        if (user) {
          const result = await fetchApi('/api/paper-trading');
          nextAccount = result.state
            ? PaperAccount.fromSnapshot(result.state)
            : new PaperAccount();
          nextVersion = result.version;
        } else {
          const saved = localStorage.getItem(GUEST_ACCOUNT_KEY);
          nextAccount = saved
            ? PaperAccount.fromSnapshot(JSON.parse(saved))
            : new PaperAccount();
        }

        if (!active) return;
        setAccount(nextAccount);
        setVersion(nextVersion);
        setSummary(nextAccount.getPortfolioSummary({ AAPL: 175.50 }));
        setLoadedUserId(userId);
        setIsHydrated(true);
      } catch (loadError) {
        if (active) setError(`Could not load portfolio: ${loadError.message}`);
      }
    }

    hydrateAccount();
    return () => { active = false; };
  }, [user?.id, authLoading]);

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError('');

    const userId = user?.id || GUEST_USER_ID;
    if (!isHydrated || loadedUserId !== userId || !account) {
      setError('Portfolio is still loading. Please try again.');
      return;
    }
    if (savingRef.current) return;

    const nextAccount = PaperAccount.fromSnapshot(account.toSnapshot());
    try {
      nextAccount.placeOrder({
        symbol,
        type: orderType,
        side,
        shares: Number(shares),
        limitPrice: Number(limitPrice),
        currentPrice,
      });

      const state = nextAccount.toSnapshot();
      if (!user) {
        localStorage.setItem(GUEST_ACCOUNT_KEY, JSON.stringify(state));
        setAccount(nextAccount);
        setSummary(nextAccount.getPortfolioSummary({ [symbol]: currentPrice }));
        return;
      }

      savingRef.current = true;
      setIsSaving(true);
      const saved = await fetchApi('/api/paper-trading', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version, state }),
      });
      if (activeUserIdRef.current === userId) {
        setAccount(nextAccount);
        setSummary(nextAccount.getPortfolioSummary({ [symbol]: currentPrice }));
        setVersion(saved.version);
      }
    } catch (orderError) {
      if (activeUserIdRef.current === userId && orderError.status === 409 && user) {
        try {
          const latest = await fetchApi('/api/paper-trading');
          const latestAccount = PaperAccount.fromSnapshot(latest.state);
          setAccount(latestAccount);
          setSummary(latestAccount.getPortfolioSummary({ AAPL: 175.50 }));
          setVersion(latest.version);
          setError('Portfolio changed elsewhere. It has been reloaded; please retry your order.');
        } catch (reloadError) {
          setError(`Portfolio changed elsewhere and could not be reloaded: ${reloadError.message}`);
        }
      } else {
        setError(orderError.message);
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <div style={{ padding: '20px', backgroundColor: '#141e30', color: '#fff', borderRadius: '8px' }}>
      <h2>Paper Trading Simulator</h2>

      {(!isHydrated || authLoading) && <p aria-live="polite">Loading portfolio…</p>}
      {!authLoading && !user && <p>Guest mode: portfolio is saved only in this browser.</p>}
      {isSaving && <p aria-live="polite">Saving portfolio…</p>}
      {summary && (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '15px', marginBottom: '20px' }}>
        <div style={{ backgroundColor: '#243b55', padding: '15px', borderRadius: '6px' }}>
          <small>Virtual Cash</small>
          <h3>${summary.cash}</h3>
        </div>
        <div style={{ backgroundColor: '#243b55', padding: '15px', borderRadius: '6px' }}>
          <small>Total Equity</small>
          <h3>${summary.totalEquity}</h3>
        </div>
        <div style={{ backgroundColor: '#243b55', padding: '15px', borderRadius: '6px' }}>
          <small>Total Profit / Loss</small>
          <h3 style={{ color: summary.totalPnl >= 0 ? '#4caf50' : '#f44336' }}>
            ${summary.totalPnl} ({summary.totalPnlPercent}%)
          </h3>
        </div>
      </div>
      )}

      {error && <div style={{ color: '#f44336', marginBottom: '15px' }}>{error}</div>}

      <form onSubmit={handlePlaceOrder} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '20px' }}>
        <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="Ticker" style={{ padding: '8px' }} />
        <input type="number" value={shares} onChange={(e) => setShares(e.target.value)} placeholder="Shares" style={{ padding: '8px' }} />
        <select value={side} onChange={(e) => setSide(e.target.value)} style={{ padding: '8px' }}>
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
        </select>
        <select value={orderType} onChange={(e) => setOrderType(e.target.value)} style={{ padding: '8px' }}>
          <option value="MARKET">MARKET</option>
          <option value="LIMIT">LIMIT</option>
        </select>
        {orderType === 'LIMIT' && (
          <input type="number" value={limitPrice} onChange={(e) => setLimitPrice(e.target.value)} placeholder="Limit Price" style={{ padding: '8px' }} />
        )}
        <button type="submit" disabled={!isHydrated || isSaving} style={{ padding: '8px 20px', cursor: 'pointer', backgroundColor: side === 'BUY' ? '#4caf50' : '#f44336', color: '#fff', border: 'none' }}>
          Submit {side} Order
        </button>
      </form>

      <h3>Open Positions</h3>
      <ul>
        {Object.entries(summary?.positions || {}).map(([sym, pos]) => (
          <li key={sym}>{sym}: {pos.shares} shares @ Avg Price ${pos.avgPrice}</li>
        ))}
      </ul>
    </div>
  );
}