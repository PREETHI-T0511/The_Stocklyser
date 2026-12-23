const express = require('express');
const { asyncHandler } = require('./asyncHandler.cjs');
const { createRequireAuth } = require('../middleware/requireAuth.cjs');
const jwt = require('jsonwebtoken');

const TICKER_PATTERN = /^[A-Z0-9.^=-]{1,15}$/;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validatePaperTradingState(state) {
  if (!isRecord(state)
    || !Number.isFinite(state.cash)
    || state.cash < 0
    || !Number.isFinite(state.initialBalance)
    || state.initialBalance <= 0
    || !isRecord(state.positions)
    || !Array.isArray(state.orders)
    || !Array.isArray(state.tradeHistory)
    || state.orders.length > 2000
    || state.tradeHistory.length > 10000
    || !state.orders.every(isRecord)
    || !state.tradeHistory.every(isRecord)) {
    return false;
  }

  return Object.entries(state.positions).every(([symbol, position]) => (
    TICKER_PATTERN.test(symbol)
    && isRecord(position)
    && Number.isFinite(position.shares)
    && position.shares > 0
    && Number.isFinite(position.avgPrice)
    && position.avgPrice >= 0
  ));
}

function normalizeScreenerState(state) {
  if (!isRecord(state) || !Array.isArray(state.watchlist) || !Array.isArray(state.alerts)) {
    return null;
  }
  if (state.watchlist.length > 100 || state.alerts.length > 100) return null;

  const watchlist = [...new Set(state.watchlist.map((symbol) => (
    typeof symbol === 'string' ? symbol.trim().toUpperCase() : ''
  )))];
  if (watchlist.some((symbol) => !TICKER_PATTERN.test(symbol))) return null;

  const alerts = state.alerts.map((alert) => {
    if (!isRecord(alert)
      || typeof alert.id !== 'string'
      || alert.id.length < 1
      || alert.id.length > 64
      || typeof alert.symbol !== 'string'
      || !TICKER_PATTERN.test(alert.symbol.trim().toUpperCase())
      || !['ABOVE', 'BELOW'].includes(alert.condition)
      || !Number.isFinite(alert.targetPrice)
      || alert.targetPrice <= 0) {
      return null;
    }

    return {
      id: alert.id,
      symbol: alert.symbol.trim().toUpperCase(),
      condition: alert.condition,
      targetPrice: alert.targetPrice,
    };
  });
  if (alerts.some((alert) => alert === null)) return null;

  return { watchlist, alerts };
}

function isValidVersion(version) {
  return Number.isSafeInteger(version) && version >= 0;
}

function createUserStateRouter({ User, jwtSecret, cookieName }) {
  const router = express.Router();
  const requireAuth = createRequireAuth({ User, jwt, jwtSecret, cookieName });

  router.get('/paper-trading', requireAuth, (req, res) => {
    res.json({
      version: req.authUser.paperTradingVersion,
      state: req.authUser.paperTrading,
    });
  });

  router.put('/paper-trading', requireAuth, asyncHandler(async (req, res) => {
    const { version, state } = req.body || {};
    if (!isValidVersion(version) || !validatePaperTradingState(state)) {
      return res.status(400).json({ error: 'Invalid paper-trading state or version' });
    }

    const updatedUser = await User.findOneAndUpdate(
      { _id: req.authUser.id, paperTradingVersion: version },
      { $set: { paperTrading: state }, $inc: { paperTradingVersion: 1 } },
      { new: true, runValidators: true },
    );
    if (!updatedUser) {
      return res.status(409).json({ error: 'Paper-trading state changed; reload before saving' });
    }

    return res.json({
      version: updatedUser.paperTradingVersion,
      state: updatedUser.paperTrading,
    });
  }));

  router.get('/screener/state', requireAuth, (req, res) => {
    res.json({
      version: req.authUser.screenerVersion,
      state: req.authUser.screener,
    });
  });

  router.put('/screener/state', requireAuth, asyncHandler(async (req, res) => {
    const { version, state } = req.body || {};
    const normalizedState = normalizeScreenerState(state);
    if (!isValidVersion(version) || !normalizedState) {
      return res.status(400).json({ error: 'Invalid screener state or version' });
    }

    const updatedUser = await User.findOneAndUpdate(
      { _id: req.authUser.id, screenerVersion: version },
      { $set: { screener: normalizedState }, $inc: { screenerVersion: 1 } },
      { new: true, runValidators: true },
    );
    if (!updatedUser) {
      return res.status(409).json({ error: 'Screener state changed; reload before saving' });
    }

    return res.json({
      version: updatedUser.screenerVersion,
      state: updatedUser.screener,
    });
  }));

  return router;
}

module.exports = {
  createUserStateRouter,
  normalizeScreenerState,
  validatePaperTradingState,
};
