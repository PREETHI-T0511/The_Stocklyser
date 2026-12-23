const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createRequireAuth } = require('../middleware/requireAuth.cjs');
const { asyncHandler } = require('./asyncHandler.cjs');

const COOKIE_NAME = 'stocklyser_session';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function createAuthRouter({ User, jwtSecret, cookieOptions }) {
  const router = express.Router();
  const requireAuth = createRequireAuth({
    User,
    jwt,
    jwtSecret,
    cookieName: COOKIE_NAME,
  });

  function setSessionCookie(res, userId) {
    const token = jwt.sign({ sub: userId }, jwtSecret, { expiresIn: '7d' });
    res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: TOKEN_TTL_MS });
  }

  router.post('/signup', asyncHandler(async (req, res) => {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body.password;

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'A valid email address is required' });
    }
    if (typeof password !== 'string'
      || password.length < 8
      || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ error: 'Password must be at least 8 characters and at most 72 UTF-8 bytes' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    let user;
    try {
      user = await User.create({ email, passwordHash });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ error: 'An account with that email already exists' });
      }
      throw error;
    }

    setSessionCookie(res, user.id);
    return res.status(201).json({
      message: 'Account created successfully',
      user: { id: user.id, email: user.email },
    });
  }));

  router.post('/login', asyncHandler(async (req, res) => {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body.password;
    if (!email || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    setSessionCookie(res, user.id);
    return res.json({ message: 'Login successful', user: { id: user.id, email: user.email } });
  }));

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: { id: req.authUser.id, email: req.authUser.email } });
  });

  router.post('/logout', (req, res) => {
    const { maxAge, ...clearOptions } = cookieOptions;
    res.clearCookie(COOKIE_NAME, clearOptions);
    res.status(204).end();
  });

  return router;
}

module.exports = { createAuthRouter };
