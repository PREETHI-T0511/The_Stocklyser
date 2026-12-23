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
    <main className="terminal-page paper-trading-page">
      <h2>Paper Trading Simulator</h2>

      {(!isHydrated || authLoading) && <p aria-live="polite">Loading portfolio…</p>}
      {!authLoading && !user && <p>Guest mode: portfolio is saved only in this browser.</p>}
      {isSaving && <p aria-live="polite">Saving portfolio…</p>}
      {summary && (
      <div className="paper-summary-grid">
        <div className="paper-summary-card">
          <small>Virtual Cash</small>
          <h3>${summary.cash}</h3>
        </div>
        <div className="paper-summary-card">
          <small>Total Equity</small>
          <h3>${summary.totalEquity}</h3>
        </div>
        <div className="paper-summary-card">
          <small>Total Profit / Loss</small>
          <h3 className={summary.totalPnl >= 0 ? 'positive' : 'negative'}>
            ${summary.totalPnl} ({summary.totalPnlPercent}%)
          </h3>
        </div>
      </div>
      )}

      {error && <div className="terminal-error" role="alert">{error}</div>}

      <form className="paper-order-form" onSubmit={handlePlaceOrder}>
        <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="Ticker" aria-label="Ticker" />
        <input type="number" value={shares} onChange={(e) => setShares(e.target.value)} placeholder="Shares" aria-label="Shares" />
        <select value={side} onChange={(e) => setSide(e.target.value)} aria-label="Order side">
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
        </select>
        <select value={orderType} onChange={(e) => setOrderType(e.target.value)} aria-label="Order type">
          <option value="MARKET">MARKET</option>
          <option value="LIMIT">LIMIT</option>
        </select>
        {orderType === 'LIMIT' && (
          <input type="number" value={limitPrice} onChange={(e) => setLimitPrice(e.target.value)} placeholder="Limit Price" aria-label="Limit price" />
        )}
        <button className={`trade-submit ${side === 'BUY' ? 'trade-submit-buy' : 'trade-submit-sell'}`} type="submit" disabled={!isHydrated || isSaving}>
          Submit {side} Order
        </button>
      </form>

      <h3>Open Positions</h3>
      <ul className="paper-positions-list">
        {Object.entries(summary?.positions || {}).map(([sym, pos]) => (
          <li key={sym}>{sym}: {pos.shares} shares @ Avg Price ${pos.avgPrice}</li>
        ))}
      </ul>
    </main>
  );
}