import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import './navbar.css';
import { useAuth } from './AuthContext';
import { fetchApi } from './api.js';

const TRENDING_SYMBOLS = ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'SPY'];

const NAV_ITEMS = [
  { path: '/', label: 'Stocks', icon: 'stocks' },
  { path: '/compare', label: 'Compare', icon: 'compare' },
  { path: '/ai-analyst', label: 'AI Analyst', icon: 'research' },
  { path: '/news', label: 'News', icon: 'news' },
  { path: '/backtest', label: 'Backtester', icon: 'backtest' },
  { path: '/paper-trading', label: 'Paper Trading', icon: 'portfolio' },
  { path: '/portfolio-risk', label: 'Portfolio Risk', icon: 'risk' },
  { path: '/screener', label: 'Screener', icon: 'screener' },
  { path: '/commodities', label: 'Commodities', icon: 'commodities' },
  { path: '/aboutUs', label: 'About', icon: 'about' },
  { path: '/terms', label: 'Terms', icon: 'terms' },
];

function NavIcon({ name }) {
  const paths = {
    stocks: <><path d="M3 17.5 8 12l3.5 3.5L19 7" /><path d="M14 7h5v5" /></>,
    compare: <><path d="M4 19V5m0 14h16" /><path d="m7 15 3-4 3 2 5-7" /></>,
    research: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4M8 10.5h5m-2.5-2.5v5" /></>,
    news: <><path d="M5 4h12a2 2 0 0 1 2 2v14H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" /><path d="M7 8h8M7 12h10M7 16h6" /></>,
    backtest: <><path d="M4 18V6m0 12h16" /><path d="m7 14 3-4 3 2 5-6" /></>,
    portfolio: <><path d="M3 8h18v12H3z" /><path d="M8 8V5h8v3m-5 5h2" /></>,
    risk: <><path d="M12 3 20 6v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-3Z" /><path d="m8 12 2.5 2.5L16 9" /></>,
    screener: <><path d="M4 5h16M7 12h10m-7 7h4" /><circle cx="8" cy="5" r="1.5" /><circle cx="14" cy="12" r="1.5" /></>,
    commodities: <><path d="M4 18 12 4l8 14H4Z" /><path d="M8 14h8" /></>,
    about: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></>,
    terms: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h5M9 12h6m-6 4h6" /></>,
  };

  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

function formatPrice(value) {
  return Number.isFinite(value)
    ? value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '—';
}

export default function AppNavbar() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [trendingQuotes, setTrendingQuotes] = useState([]);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isLoading, authError, logout } = useAuth();

  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setSearchError('');
      setSearching(false);
      return undefined;
    }

    let active = true;
    const timeout = setTimeout(async () => {
      setSearching(true);
      setSearchError('');
      try {
        const result = await fetchApi(`/api/market/search?q=${encodeURIComponent(query)}`);
        if (active) setSearchResults(result.results);
      } catch (error) {
        if (active) setSearchError(error.message);
      } finally {
        if (active) setSearching(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [searchQuery]);

  useEffect(() => {
    let active = true;
    const loadTrending = async () => {
      const results = await Promise.allSettled(TRENDING_SYMBOLS.map(async (symbol) => {
        const data = await fetchApi(
          `/api/market/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m`,
        );
        return {
          symbol,
          price: Number(data.meta.price),
          change: Number(data.meta.change),
          changePercent: Number(data.meta.changePercent),
        };
      }));
      if (active) {
        setTrendingQuotes(results
          .filter((result) => result.status === 'fulfilled')
          .map((result) => result.value));
      }
    };

    loadTrending();
    const intervalId = setInterval(loadTrending, 60000);
    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, []);

  const handleLogout = async (event) => {
    event.preventDefault();
    try {
      await logout();
      navigate('/');
    } catch (error) {
      console.error('Logout failed:', error);
      alert(`Error: ${error.message}`);
    }
  };

  const selectSymbol = (symbol) => {
    setSearchQuery('');
    setSearchResults([]);
    navigate(`/stocks?symbol=${encodeURIComponent(symbol)}`);
  };

  return (
    <header className="app-navbar">
      <div className="navbar-top-row">
        <Link to="/" className="navbar-brand" aria-label="StockLyser home">
          <img src="/chart.png" alt="" className="navbar-brand-logo" />
          <span className="navbar-brand-name">StockLyser</span>
        </Link>

        <div className="navbar-search">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.5" />
            <path d="m13 13 4 4" />
          </svg>
          <input
            type="search"
            aria-label="Search ticker, company or ETF"
            placeholder="Search ticker, company or ETF..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {searching && <span className="navbar-search-status">Searching</span>}
          {searchQuery.trim() && (searchResults.length > 0 || searchError) && (
            <div className="navbar-search-results" role="listbox">
              {searchError && <p role="alert">{searchError}</p>}
              {searchResults.map((item) => (
                <button
                  type="button"
                  key={item.symbol}
                  role="option"
                  onClick={() => selectSymbol(item.symbol)}
                >
                  <strong>{item.symbol}</strong>
                  <span>{item.name} · {item.exchange}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="navbar-auth">
          {authError && <span className="navbar-auth-error" role="alert">{authError}</span>}
          {!isLoading && user ? (
            <>
              <span className="user-email-chip" title={user.email}>{user.email}</span>
              <button className="btn-nav-login" type="button" onClick={handleLogout}>Log Out</button>
            </>
          ) : !isLoading ? (
            <>
              <Link to="/login" className="btn-nav-login">Log In</Link>
              <Link to="/signUp" className="btn-nav-signup">Sign Up</Link>
            </>
          ) : <span className="navbar-auth-loading" aria-live="polite">Checking session</span>}
        </div>
      </div>

      <nav className="navbar-links" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const isActive = item.path === '/'
            ? location.pathname === '/' || location.pathname === '/stocks'
            : location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`nav-link-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
            >
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="market-ticker-strip" aria-label="Trending market prices">
        <span className="market-ticker-label">TRENDING:</span>
        {TRENDING_SYMBOLS.map((symbol) => {
          const quote = trendingQuotes.find((item) => item.symbol === symbol);
          const isPositive = (quote?.change ?? 0) >= 0;
          const validChange = Number.isFinite(quote?.changePercent);
          return (
            <button type="button" key={symbol} onClick={() => selectSymbol(symbol)}>
              <strong>{symbol}</strong>
              <span className="ticker-price">{formatPrice(quote?.price)}</span>
              <span className={validChange ? (isPositive ? 'ticker-positive' : 'ticker-negative') : 'ticker-muted'}>
                {validChange
                  ? `${isPositive ? '+' : ''}${quote.changePercent.toFixed(2)}%`
                  : '—'}
              </span>
            </button>
          );
        })}
      </div>
    </header>
  );
}
