# OpenBell — Paper Exchange

**Version 1.0.2** · **Real markets. Paper money.**

OpenBell is a single-player stock-trading game: you get **$100,000 in virtual cash** to trade 16 real US stocks at live Yahoo Finance prices, with a mission to beat the S&P 500. No sign-up, no API keys, no real money — just a modern, fast interface with a realistic order ticket, a live portfolio and a rank to climb. Make it yours with light and dark themes, accent colours, three typefaces and accessibility settings.

---

## Start playing

1. Make sure you're on Windows with a browser (Chrome, Edge, Firefox or Safari).
2. Double-click **`start.bat`** in this folder.
3. A small console window opens and your default browser launches at `http://localhost:3000`.
4. Leave the console window open while you play. Press `Ctrl+C` in it (or just close it) to stop the server.

Nothing to install, no command line needed — the project ships with its own portable Node.js runtime in `.runtime/node.exe`.

**Requirements:** internet access (for live quotes and chart history). Your game progress is saved automatically in your browser's `localStorage` under `openbell:v1`, and your interface preferences under `openbell:ui:v1` — closing the browser and coming back resumes where you left off, in the look you chose.

### Optional launch flags

| Flag | Effect |
| --- | --- |
| `start.bat` with `PORT=3001` set in the environment | Run on a different port if 3000 is taken |
| `NO_OPEN=1` | Don't auto-open the browser (useful for headless or scripted runs) |

---

## How to play

1. **Claim your stake** — the welcome card grants $100,000 in virtual cash.
2. **Pick a stock** from the watchlist (or the scrolling ticker tape). Try the search box — filter by symbol, company name or sector (e.g. `semi`, `Energy`).
3. **Place an order.**
   - **Market order** — fills immediately at the current quote. Use the `25% / 50% / 75% / Max` buttons to size a trade quickly.
   - **Limit order** — set your price. If it's already marketable (a buy at or above the market, or a sell at or below it) it fills immediately; otherwise it rests as an open order, reserving cash (buys) or shares (sells) until it fills or you cancel.
4. **Track your book** in the **Portfolio** tab — total equity, today's move, invested vs. cash allocation, the S&P 500 race, open positions, recent activity, your rank and seven goals.
5. **Beat the Street.** Your return since you started is measured against the S&P 500's move over the same period. Outperform it to earn the *Beat the Street* goal.
6. **Make it yours.** Open **Settings** to switch theme, accent, typeface, density, motion and more — changes apply instantly.

### The fine print (market rules)

- **Whole shares only, long only.** No fractional shares, shorting, options or margin. You can't spend more than your buying power.
- **Commission-free.** Estimated total = price × shares.
- **Average cost** updates on every buy (including multiple lots). Every sell logs realized P&L against your average cost.
- **When the market is closed** (nights, weekends, US market holidays — the header pill and ticket tell you which state you're in), quotes are frozen at the last regular-session price. Market orders still fill instantly at that last price so you can play any time; limit orders wait for live ticks and fill at the first eligible price. When the market is open, prices, chart, watchlist, tape and portfolio all update live via a single Server-Sent Events stream.
- **Open orders stick around.** A limit order stays in your saved game until it fills or you cancel it — reloading the page doesn't drop it (only *Reset portfolio* clears orders).

### Ranks & goals

| Rank | XP needed |
| --- | --- |
| Rookie | 0 |
| Apprentice | 75 |
| Trader | 200 |
| Analyst | 400 |
| Portfolio Manager | 650 |
| Market Wizard | 950 |

Seven goals award XP: First move, Patience pays, Active trader, Spread the risk, In the green, Locked in, and Beat the Street. Each goal pays out once; a toast announces the unlock and any rank-up.

---

## Make it yours (Settings)

The **Settings** tab in the top bar (or bottom bar on phones) customizes the interface without touching your portfolio:

| Setting | Options |
| --- | --- |
| **Theme** | System (follows your OS light/dark preference), Light, Dark |
| **Accent** | Emerald, Ocean, Violet, Rose, Amber — drives the brand mark, focus rings and highlights |
| **Gain / loss colours** | Standard (green up, red down) or Colourblind-safe (blue up, orange down) |
| **Typeface** | Geist (clean geometric sans, default), Space Grotesk (technical display), Editorial (Instrument Serif headlines, warm serif voice) |
| **Density** | Comfortable or Compact (fits more on screen) |
| **Animation** | System default, Full motion, or Reduced motion |
| **Ticker tape** | On or Off |

- The current version (**v1.0.2**) is shown next to the **Preferences** label at the top of this Settings page. It also appears in the server startup banner and in the `version` field of `GET /api/health`.
- Preferences apply immediately and are saved separately from the game, so **Reset portfolio** keeps your look. **Reset to defaults** in Settings restores only the appearance settings.
- The theme is applied by a tiny inline script before first paint, so a dark-mode reload doesn't flash white.
- Reduced motion stops the ticker scroll, chart halos, shimmer and transitions; Full motion overrides the OS reduced-motion preference if you prefer the animation.
- Every choice is a real radio group or switch with arrow-key navigation, visible focus rings and screen-reader labels. Light-mode text tokens meet WCAG AA contrast, and the Colourblind-safe palette keeps gains and losses distinct without relying on red versus green.
- If the browser blocks `localStorage`, preferences still work for the current visit and OpenBell shows a one-time warning instead of failing silently.

---

## Features

- **Modern design system**: Geist and Geist Mono typography by default, soft glass top bar, crisp elevated cards, an accent-driven gradient brand mark, light and dark neutral palettes, plus three typeface pairings and Comfortable/Compact density modes.
- **Full Settings page** with live previews for theme, accent and type, colourblind-safe palette, ticker tape toggle, motion controls, a keyboard shortcut reference and reset-to-defaults.

- **Live real prices** for 16 large-cap stocks — NVDA, AAPL, MSFT, AMZN, GOOGL, META, TSLA, AVGO, AMD, NFLX, COST, JPM, V, JNJ, WMT, XOM — plus S&P 500, Nasdaq Composite and Dow Jones index quotes in the ticker tape.
- **Batch quotes via Server-Sent Events**: the server polls Yahoo once and fans out to every open tab; no polling from the browser, reconnect handled automatically.
- **Price chart** with 1D / 5D / 1M / 6M / 1Y ranges, a hover/drag crosshair showing the time, price and move versus the baseline, and a live marker that tracks the latest price during the session.
- **Realistic order ticket**: market vs. limit, marketable limit detection, buying-power validation, cash/share reservation, open-order management and cancellation.
- **Portfolio dashboard**: equity hero, day/unrealized/realized P&L pills, allocation bar, S&P 500 benchmark race with alpha, positions table (largest holding first) with click-a-symbol-to-trade and one-click Sell buttons, and an expandable activity ledger.
- **Game feel**: XP, six ranks, seven goals, micro-animations, price flash ticks, toasts, onboarding overlay, help sheet, and a reset confirmation — all with keyboard support, three motion modes and `prefers-reduced-motion` handling.
- **Responsive**: three-column desktop, tablet layouts with a horizontal watchlist strip, and a phone layout with a three-item bottom navigation bar and card-style positions.
- **Zero dependencies**: Node.js built-ins on the server, vanilla ES modules on the client, self-hosted fonts. No build step, no `npm install`.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `/` | Jump to the Trade view and focus the watchlist search |
| `Esc` | Close a dialog, or clear the watchlist search while typing in it |
| `←` / `→` (also `Home` / `End`) | Move between chart range tabs when one is focused, or between options in a Settings radio group |
| `Enter` | Place the trade from the shares or limit-price field |
| `Space` | Toggle the focused switch in Settings |
| `Tab` / `Shift+Tab` | Cycle focus inside dialogs (focus is trapped while a modal is open) |

---

## Data & disclaimers

- Quotes and historical bars come from **Yahoo Finance's public endpoints** (no API key). They can be delayed, incomplete, or briefly unavailable; when a refresh fails the app shows a *Reconnecting* / stale state and keeps the last known prices.
- If quotes can't be fetched, the app still opens, shows a reconnecting state and retries automatically in the background.
- Market hours (pre-market, regular, after-hours, closed) and US market holidays are computed for **New York time**.
- OpenBell is an educational game. It is not affiliated with Yahoo Finance or any exchange, and nothing in it is financial advice. **No real money, orders or trades are involved.**

### Limitations

- Only the 16 listed stocks are tradable; indices are display-only.
- Orders placed while the market is closed fill at the last regular-session price, which is not how a real exchange behaves — it's a deliberate choice so the game is playable around the clock.
- Game state lives in this browser only under `openbell:v1`; appearance preferences live separately under `openbell:ui:v1` (clearing site data resets both, while *Reset portfolio* leaves your appearance settings intact). There are no accounts or cloud sync.
- Limit orders are simulated against quotes polled roughly every few seconds while the page is open, so intrabar touches can be missed and fills occur at the first polled price that satisfies the limit (never worse than your limit).

---

## Project layout

```
start.bat               One-click launcher (uses the bundled runtime)
server.js               Zero-dependency HTTP server: static files, API, SSE, quote poller
server/market.js        Stock/index universe, Yahoo adapters, market calendar & chart buckets
.runtime/               Portable Node.js 22 runtime (node.exe) — no install needed
public/
  index.html            Single-page markup (Trade, Portfolio + Settings views, overlays)
  css/                  base.css · trade.css · portfolio.css · overlays.css · theme.css · responsive.css
  js/
    app.js              Main controller: rendering, ticket, orders, views, overlays
    ui.js               Appearance preferences: theme, accent, palette, font, density, motion, tape
    store.js            Game state, order matching, P&L, ranks, goals, persistence
    chart.js            SVG price chart and watchlist sparklines
    api.js              REST + SSE client with reconnect
    util.js             Formatting, time-zone, DOM and motion helpers
  assets/               Self-hosted fonts (Geist, Geist Mono, Space Grotesk, Instrument Serif,
                        Manrope, JetBrains Mono) + favicon
```

### HTTP API (used by the frontend)

| Route | Purpose |
| --- | --- |
| `GET /api/market` | Snapshot: quotes with sparks, market state, config (universe, starting cash) |
| `GET /api/stream` | SSE stream: `quotes` events with light quotes and market state |
| `GET /api/chart?symbol=NVDA&range=1D` | Historical bars for a stock (`1D`, `5D`, `1M`, `6M`, `1Y`) |
| `GET /api/health` | Health probe: `{ ok, version, quotes, stale, fetchedAt, market }` |

---

## Troubleshooting

- **"Port 3000 is already in use"** — another copy of OpenBell (or another app) is using the port. Close it, or set `PORT=3001` before running `start.bat`.
- **Browser didn't open** — visit `http://localhost:3000` manually.
- **Quotes show "Reconnecting"** — your connection or Yahoo's endpoint is temporarily unavailable; OpenBell retries automatically. Check your internet connection and the server console window.
- **"OpenBell could not find its bundled Node runtime"** — the `.runtime` folder is missing; re-download the complete project folder.
- **Want a clean slate?** Use **Reset portfolio** at the bottom of the Portfolio view. It asks for confirmation and restores the $100,000 starting stake, clears positions, orders, activity, XP and goals — your Settings choices are kept.
- **Want the default look back?** Open **Settings** and choose **Reset to defaults**. To clear everything, including the game and preferences, clear site data for `localhost:3000` in your browser.

Enjoy the bell.
