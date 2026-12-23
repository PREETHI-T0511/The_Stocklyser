import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import './navbar.css';
import { useAuth } from './AuthContext';

export default function AppNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isLoading, authError, logout } = useAuth();

  const handleLogout = async (e) => {
    e.preventDefault();
    try {
      await logout();
      navigate('/');
    } catch (error) {
      console.error('Logout failed:', error);
      alert(`Error: ${error.message}`);
    }
  };

  const navItems = [
    { path: '/', label: '📈 Stocks' },
    { path: '/compare', label: '📊 Compare & Heatmap' },
    { path: '/ai-analyst', label: '🤖 AI Analyst' },
    { path: '/news', label: '📰 News & Earnings' },
    { path: '/backtest', label: '📉 Backtester' },
    { path: '/paper-trading', label: '💼 Paper Trading' },
    { path: '/portfolio-risk', label: '🛡️ Portfolio Risk' },
    { path: '/screener', label: '🔎 Screener' },
    { path: '/commodities', label: '🪙 Commodities & Crypto' },
    { path: '/aboutUs', label: 'ℹ️ About Us' },
    { path: '/terms', label: '📄 Terms' },
  ];

  return (
    <nav className="app-navbar">
      <Link to="/" className="navbar-brand">
        <img src="/chart.png" alt="StockLyser Logo" className="navbar-brand-logo" />
        <span className="navbar-brand-name">StockLyser</span>
      </Link>

      <button
        className="mobile-nav-toggle"
        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        aria-label="Toggle navigation"
      >
        ☰
      </button>

      <div className={`navbar-links ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        {navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`nav-link-item ${location.pathname === item.path ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {item.label}
          </Link>
        ))}
      </div>

      <div className="navbar-auth">
        {authError && <span role="alert">{authError}</span>}
        {!isLoading && user ? (
          <>
            <span className="user-email-chip" title={user.email}>
              👤 {user.email}
            </span>
            <button className="btn-nav-logout" onClick={handleLogout}>
              Logout
            </button>
          </>
        ) : !isLoading ? (
          <>
            <Link to="/login" className="btn-nav-login">
              Log In
            </Link>
            <Link to="/signUp" className="btn-nav-signup">
              Sign Up
            </Link>
          </>
        ) : <span aria-live="polite">Checking session…</span>}
      </div>
    </nav>
  );
}
