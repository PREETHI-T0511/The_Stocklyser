# The_Stocklyser

The_Stocklyser is a React/Vite financial analysis application with an Express API and MongoDB-backed accounts and user state.

## Features

- **Authentication and persistence:** email/password signup and login, bcrypt password hashes, and seven-day JWT sessions in HttpOnly cookies. Paper-trading portfolios and screener alerts/watchlists persist per authenticated user; guests keep local-only state.
- **Market data resilience:** in-memory TTL caching and request deduplication for chart and symbol-search requests. If an upstream request fails, a cached snapshot is returned with `stale: true` and its `cachedAt` timestamp.
- **Strategy backtesting:** SMA crossover, RSI mean-reversion, and MACD crossover strategies, with configurable parameters, transaction costs, and an overlaid Buy & Hold benchmark. The current backtest API uses synthetic candles.
- **Portfolio risk:** Sharpe ratio, beta, and VaR metrics, historical stress scenarios, and seeded Monte Carlo percentile projections. The risk page uses illustrative sample positions unless positions are supplied to the component.
- **Paper trading:** virtual cash, positions, orders, and trade history.
- **Screener:** market screening with price alerts and watchlists.
- **News and earnings sentiment:** company news and earnings context with sentiment analysis.
- **Grounded AI research assistant:** generates stock research from retrieved information.
- **Multi-stock comparison and sector heatmap:** compare stock performance and view sector-level performance.
- **Commodities and crypto dashboards:** Gold, Silver, and Bitcoin pages.

## Project structure

```text
The_Stocklyser/
├── index.html, index.jsx          # Vite entry point and client routes
├── AppNavbar.jsx, AuthContext.jsx # Navigation and authentication state
├── StockDashboard.jsx             # Market chart and symbol search
├── CompareAndHeatmap.jsx          # Multi-stock comparison and sector view
├── Backtester.jsx                 # Strategy backtesting UI
├── PortfolioRisk.jsx              # Portfolio risk, stress, and projection UI
├── PaperTrading.jsx, Screener.jsx # Trading and screener interfaces
├── AIResearchAssistant.jsx        # Grounded research interface
├── NewsAndEarnings.jsx            # News and earnings sentiment interface
├── CommoditiesPage.jsx            # Commodities and digital assets
├── app.cjs, server.cjs            # Express API and MongoDB server startup
├── routes/, middleware/, models/  # Authentication and user-state routes
├── marketService.cjs              # Market data, cache, comparison, and sectors
├── marketCache.cjs                 # In-memory TTL cache
├── *Service.cjs, *Utils.js         # Feature services and calculation helpers
├── tests/                           # Vitest unit and integration tests
├── public/                          # Static images and icons
├── package.json, vite.config.js     # Scripts, dependencies, and dev proxy
├── render.yaml, vercel.json         # Render services and Vercel API rewrite
└── .env.example                     # Backend and frontend environment template
```

## Requirements and local setup

- Node.js 20.19+ or 22.12+
- MongoDB, local or hosted

```bash
git clone https://github.com/PREETHI-T0511/The_Stocklyser.git
cd The_Stocklyser
npm install
cp .env.example .env
```

Set `MONGODB_URI` and a private `JWT_SECRET` of at least 32 characters in `.env`. Start MongoDB, then run:

```bash
npm start
```

This runs the Vite frontend at `http://localhost:3000` and the API at `http://localhost:5000`. Vite proxies `/api` requests to the local API. To run either process separately, use `npm run dev` or `npm run server`.

Run the test suite with Vitest:

```bash
npm test
```

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string. |
| `JWT_SECRET` | Yes | Signing secret; the server requires at least 32 characters. |
| `PORT` | No | API port; defaults to `5000`. |
| `CORS_ORIGINS` | No | Comma-separated allowed browser origins. Defaults to local Vite origins. |
| `AUTH_COOKIE_SAME_SITE` | No | `lax` by default; may be `lax`, `strict`, or `none`. Production cookies use `Secure`; cookies are always `HttpOnly`. |
| `MARKET_CACHE_MAX_ENTRIES` | No | Maximum in-memory market-cache entries; default `500`. |
| `MARKET_UPSTREAM_MAX_RETRIES` | No | Upstream market-data retries; default `2`. |
| `MARKET_CHART_INTRADAY_TTL_SECONDS` | No | Intraday chart cache TTL; default `15`. |
| `MARKET_CHART_SHORT_TTL_SECONDS` | No | Short-range chart cache TTL; default `60`. |
| `MARKET_CHART_LONG_TTL_SECONDS` | No | Long-range chart cache TTL; default `300`. |
| `MARKET_SEARCH_TTL_SECONDS` | No | Search cache TTL; default `300`. |
| `VITE_API_BASE_URL` | No | API origin override. Leave empty for same-origin `/api` proxying. |

Cache TTLs are in seconds. Chart data uses the intraday TTL for intraday intervals, the long TTL for long-range requests, and the short TTL otherwise.

## API

Authenticated routes use the `stocklyser_session` HttpOnly JWT cookie. Signup and login set it; `/api/auth/me` and persisted user-state routes require it.

| Method | Endpoint | Purpose and response |
| --- | --- | --- |
| `GET` | `/` | API health status and timestamp. |
| `POST` | `/api/auth/signup` | Body: `{ "email", "password" }`. Creates an account, sets the session cookie, returns the user. |
| `POST` | `/api/auth/login` | Body: `{ "email", "password" }`. Sets the session cookie and returns the user. |
| `GET` | `/api/auth/me` | Returns the current authenticated user. |
| `POST` | `/api/auth/logout` | Clears the session cookie; returns `204`. |
| `GET` | `/api/paper-trading` | Authenticated. Returns `{ "version", "state" }` for the user's portfolio. |
| `PUT` | `/api/paper-trading` | Authenticated. Body: `{ "version", "state" }`; version checks prevent overwriting newer state. |
| `GET` | `/api/screener/state` | Authenticated. Returns `{ "version", "state": { "watchlist", "alerts" } }`. |
| `PUT` | `/api/screener/state` | Authenticated. Body: `{ "version", "state": { "watchlist", "alerts" } }`; uses version checks. |
| `GET` | `/api/market/chart/:symbol?range=1mo&interval=1d` | Returns `{ "meta", "candles", "stale", "cachedAt" }`. `range` and `interval` are optional. |
| `GET` | `/api/market/search?q=...` | Returns `{ "results": [...], "stale", "cachedAt" }`. Each result contains `symbol`, `name`, `exchange`, and `type`; `results` is an array, including for an empty query. |
| `GET` | `/api/stocks/candles?symbol=AAPL` | Returns sample candles marked as delayed, with a delay disclaimer. |
| `POST` | `/api/ai/research` | Body: `{ "symbol": "AAPL", "query": "..." }`; returns a grounded research report. |
| `GET` | `/api/news/sentiment?symbol=AAPL` | Returns news and earnings sentiment for the symbol. |
| `POST` | `/api/backtest` | Runs a strategy on synthetic candles. Accepts `strategy` (`sma`, `rsi`, or `macd`), initial capital, and strategy-specific parameters; response includes strategy and Buy & Hold results. |

Example market-search response:

```json
{
  "results": [
    { "symbol": "AAPL", "name": "Apple Inc.", "exchange": "NMS", "type": "EQUITY" }
  ],
  "stale": false,
  "cachedAt": "2026-01-01T12:00:00.000Z"
}
```

The chart and search endpoints set `stale: true` when serving a cached snapshot after an upstream failure. `cachedAt` identifies when that snapshot was stored.

## Render deployment and session cookies

`render.yaml` defines a Node backend and a separate static frontend. Configure the backend's `MONGODB_URI`, `JWT_SECRET` (at least 32 characters), and `CORS_ORIGINS` in Render; `PORT` and production mode are configured by the service definition. Keep secrets in Render's environment settings, not in the repository.

For a **same-origin API proxy** (recommended), leave `VITE_API_BASE_URL` empty and proxy `/api/*` to the Render backend. The Vercel rewrite in `vercel.json` does this for the configured backend. The browser then uses the normal `SameSite=Lax` cookie; production sets `Secure`, and the session cookie remains `HttpOnly`.

If the frontend instead calls the Render API **directly from another origin**, set `VITE_API_BASE_URL` to the backend origin, set `CORS_ORIGINS` to the exact frontend origin, and set `AUTH_COOKIE_SAME_SITE=none`. `SameSite=None` cookies must be `Secure` (the server enforces this), and browser third-party-cookie restrictions may still affect cross-site sessions. A same-origin proxy avoids that cross-site cookie dependency.
