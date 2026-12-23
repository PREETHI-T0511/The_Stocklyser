import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const User = require('../models/User.cjs');
const { createApp } = require('../app.cjs');

const JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';

describe('Auth and user persistence API', () => {
  let mongo;
  let server;
  let baseUrl;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    const app = createApp({
      jwtSecret: JWT_SECRET,
      allowedOrigins: ['http://localhost:3000'],
      isProduction: true,
    });
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }, 120000);

  beforeEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
  });

  async function request(path, { method = 'GET', body, cookie } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;

    return fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function signup(email) {
    const response = await request('/api/auth/signup', {
      method: 'POST',
      body: { email, password: 'strong-pass-123' },
    });
    const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
    return { response, cookie };
  }

  test('signs up with a secure HttpOnly cookie and rejects duplicate email', async () => {
    const { response, cookie } = await signup('Person@example.com');
    expect(response.status).toBe(201);
    expect(cookie).toContain('stocklyser_session=');
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
    expect(response.headers.get('set-cookie')).toContain('Secure');
    expect(response.headers.get('set-cookie')).toContain('SameSite=Lax');
    expect((await response.json()).user.email).toBe('person@example.com');

    const duplicate = await request('/api/auth/signup', {
      method: 'POST',
      body: { email: 'person@example.com', password: 'strong-pass-123' },
    });
    expect(duplicate.status).toBe(409);
  });

  test('validates login and returns the verified session user', async () => {
    await signup('login@example.com');

    const invalidLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'login@example.com', password: 'wrong-password' },
    });
    expect(invalidLogin.status).toBe(401);

    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'login@example.com', password: 'strong-pass-123' },
    });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie').split(';', 1)[0];

    const me = await request('/api/auth/me', { cookie });
    expect(me.status).toBe(200);
    expect((await me.json()).user.email).toBe('login@example.com');
    expect((await request('/api/auth/me')).status).toBe(401);
  });

  test('isolates paper-trading and screener state and rejects stale versions', async () => {
    const alice = await signup('alice@example.com');
    const bob = await signup('bob@example.com');
    const aliceCookie = alice.cookie;
    const bobCookie = bob.cookie;

    const paperState = {
      cash: 99000,
      initialBalance: 100000,
      positions: { AAPL: { shares: 2, avgPrice: 500 } },
      orders: [],
      tradeHistory: [],
    };
    const alicePaper = await request('/api/paper-trading', {
      method: 'PUT',
      cookie: aliceCookie,
      body: { version: 0, state: paperState },
    });
    expect(alicePaper.status).toBe(200);

    const screenerState = {
      watchlist: ['AAPL'],
      alerts: [{ id: 'alert-1', symbol: 'AAPL', condition: 'ABOVE', targetPrice: 200 }],
    };
    const aliceScreener = await request('/api/screener/state', {
      method: 'PUT',
      cookie: aliceCookie,
      body: { version: 0, state: screenerState },
    });
    expect(aliceScreener.status).toBe(200);

    const bobPaper = await request('/api/paper-trading', { cookie: bobCookie });
    expect((await bobPaper.json()).state.positions).toEqual({});
    const bobScreener = await request('/api/screener/state', { cookie: bobCookie });
    expect((await bobScreener.json()).state).toEqual({ alerts: [], watchlist: [] });

    const [firstSave, staleSave] = await Promise.all([
      request('/api/paper-trading', {
        method: 'PUT',
        cookie: aliceCookie,
        body: { version: 1, state: paperState },
      }),
      request('/api/paper-trading', {
        method: 'PUT',
        cookie: aliceCookie,
        body: { version: 1, state: { ...paperState, cash: 1 } },
      }),
    ]);
    expect([firstSave.status, staleSave.status].sort()).toEqual([200, 409]);

    const [firstScreenerSave, staleScreenerSave] = await Promise.all([
      request('/api/screener/state', {
        method: 'PUT',
        cookie: aliceCookie,
        body: { version: 1, state: screenerState },
      }),
      request('/api/screener/state', {
        method: 'PUT',
        cookie: aliceCookie,
        body: { version: 1, state: { watchlist: ['MSFT'], alerts: [] } },
      }),
    ]);
    expect([firstScreenerSave.status, staleScreenerSave.status].sort()).toEqual([200, 409]);
  });
});
