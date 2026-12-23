const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const User = require('./models/User.cjs');
const { createAuthRouter } = require('./routes/auth.cjs');
const { createUserStateRouter } = require('./routes/userState.cjs');
const { getChart, searchSymbols } = require('./marketService.cjs');
const { generateGroundedResearch } = require('./aiResearchService.cjs');
const { getNewsAndSentiment } = require('./newsAndSentimentService.cjs');
const { runStrategyBacktest } = require('./backtestService.cjs');

const COOKIE_NAME = 'stocklyser_session';

function createApp({
  jwtSecret = process.env.JWT_SECRET,
  userModel = User,
  allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean),
  cookieSameSite = process.env.AUTH_COOKIE_SAME_SITE || 'lax',
  isProduction = process.env.NODE_ENV === 'production',
} = {}) {
  cookieSameSite = cookieSameSite.toLowerCase();
  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be configured before creating the API app');
  }
  if (!['lax', 'strict', 'none'].includes(cookieSameSite)) {
    throw new Error('AUTH_COOKIE_SAME_SITE must be lax, strict, or none');
  }

  const app = express();
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction || cookieSameSite === 'none',
    sameSite: cookieSameSite,
    path: '/api',
  };

  app.use(cors({
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.includes(origin.replace(/\/$/, '')));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type'],
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api/auth', createAuthRouter({
    User: userModel,
    jwtSecret,
    cookieOptions,
  }));
  app.use('/api', createUserStateRouter({
    User: userModel,
    jwtSecret,
    cookieName: COOKIE_NAME,
  }));

  app.get('/api/market/chart/:symbol', async (req, res, next) => {
    try {
      const { range = '1mo', interval = '1d' } = req.query;
      res.json(await getChart(req.params.symbol, range, interval));
    } catch (error) {
      console.error('Market chart request failed:', error);
      res.status(502).json({ error: 'Failed to fetch market chart data' });
    }
  });

  app.get('/api/market/search', async (req, res) => {
    try {
      res.json(await searchSymbols(req.query.q || ''));
    } catch (error) {
      console.error('Market symbol search failed:', error);
      res.status(502).json({ error: 'Failed to search market symbols' });
    }
  });

  app.get('/api/stocks/candles', (req, res) => {
    const { symbol = 'AAPL' } = req.query;
    const mockCandles = Array.from({ length: 60 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (60 - index));
      const basePrice = 150 + Math.sin(index / 5) * 10;
      return {
        time: date.toISOString().split('T')[0],
        open: Number((basePrice - 1).toFixed(2)),
        high: Number((basePrice + 2).toFixed(2)),
        low: Number((basePrice - 2).toFixed(2)),
        close: Number((basePrice + 0.5).toFixed(2)),
        volume: Math.floor(1000000 + Math.random() * 500000),
      };
    });

    res.json({
      symbol: String(symbol).toUpperCase(),
      data: mockCandles,
      isDelayed: true,
      delayMinutes: 15,
      disclaimer: 'Market data delayed by 15 minutes. For analysis purposes only.',
    });
  });

  app.post('/api/ai/research', async (req, res) => {
    try {
      const { symbol = 'AAPL', query = 'Analyze current financial performance' } = req.body;
      res.json(await generateGroundedResearch(symbol, query));
    } catch (error) {
      console.error('AI research request failed:', error);
      res.status(500).json({ error: 'Failed to generate research report' });
    }
  });

  app.get('/api/news/sentiment', async (req, res) => {
    try {
      res.json(await getNewsAndSentiment(req.query.symbol || 'AAPL'));
    } catch (error) {
      console.error('News sentiment request failed:', error);
      res.status(502).json({ error: 'Failed to fetch news and sentiment data' });
    }
  });

  app.post('/api/backtest', (req, res) => {
    const body = req.body || {};
    const toNumber = (value, fallback) => (value === undefined ? fallback : Number(value));
    const mockCandles = Array.from({ length: 120 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (120 - index));
      const close = 100 + Math.sin(index / 6) * 15 + (index * 0.2);
      return {
        time: date.toISOString().split('T')[0],
        open: close - 0.5,
        high: close + 1.5,
        low: close - 1.5,
        close: Number(close.toFixed(2)),
        volume: 50000,
      };
    });

    try {
      res.json(runStrategyBacktest(mockCandles, {
        strategy: body.strategy || 'sma',
        shortPeriod: toNumber(body.shortPeriod, 5),
        longPeriod: toNumber(body.longPeriod, 20),
        rsiPeriod: toNumber(body.rsiPeriod, 14),
        oversoldThreshold: toNumber(body.oversoldThreshold, 30),
        overboughtThreshold: toNumber(body.overboughtThreshold, 70),
        fastPeriod: toNumber(body.fastPeriod, 12),
        slowPeriod: toNumber(body.slowPeriod, 26),
        signalPeriod: toNumber(body.signalPeriod, 9),
        initialCapital: toNumber(body.initialCapital, 10000),
      }));
    } catch (error) {
      res.status(400).json({ error: error.message || 'Failed to execute backtest' });
    }
  });

  app.get('/', (req, res) => {
    res.json({ status: 'Stocklyser API Service Online', timestamp: new Date() });
  });

  app.use((error, req, res, next) => {
    console.error('Unhandled API request error:', error);
    const status = Number.isInteger(error.status) && error.status < 500 ? error.status : 500;
    res.status(status).json({
      error: status === 500 ? 'Internal server error' : error.message,
    });
  });

  return app;
}

module.exports = { createApp };
