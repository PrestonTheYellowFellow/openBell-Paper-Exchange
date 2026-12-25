import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import {
  STOCKS,
  INDICES,
  CHART_RANGES,
  getMarketState,
  fetchQuotes,
  fetchChart,
  lightQuote,
  chartFromQuote,
} from './server/market.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const APP_VERSION = '1.0.2';
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const STARTING_CASH = 100000;
const NO_OPEN = Boolean(process.env.NO_OPEN) || process.argv.includes('--no-open');

const STOCK_SYMBOLS = new Set(STOCKS.map((s) => s.symbol));

/* ------------------------------------------------------------------ */
/* Live market feed (single poller shared by every connected client)   */
/* ------------------------------------------------------------------ */

class MarketFeed {
  constructor() {
    this.quotes = [];
    this.bySymbol = new Map();
    this.market = getMarketState();
    this.fetchedAt = 0;
    this.stale = true;
    this.lastError = null;
    this.lastLoggedError = 0;
    this.clients = new Set();
    this.timer = null;
    this.refreshing = false;
    this.stopped = false;
  }

  snapshot() {
    return {
      serverTime: Date.now(),
      fetchedAt: this.fetchedAt,
      stale: this.stale,
      error: this.lastError,
      market: this.market,
      config: {
        startingCash: STARTING_CASH,
        stocks: STOCKS,
        indices: INDICES,
      },
      quotes: this.quotes,
    };
  }

  lightSnapshot() {
    return {
      serverTime: Date.now(),
      fetchedAt: this.fetchedAt,
      stale: this.stale,
      error: this.lastError,
      market: this.market,
      quotes: this.quotes.map(lightQuote),
    };
  }

  async refresh() {
    if (this.refreshing || this.stopped) return;
    this.refreshing = true;
    clearTimeout(this.timer);
    try {
      const quotes = await fetchQuotes();
      this.quotes = quotes;
      this.bySymbol = new Map(quotes.map((q) => [q.symbol, q]));
      this.fetchedAt = Date.now();
      this.stale = false;
      this.lastError = null;
    } catch (error) {
      this.stale = true;
      this.lastError = 'Live market data is temporarily unavailable.';
      const now = Date.now();
      if (now - this.lastLoggedError > 30000) {
        this.lastLoggedError = now;
        console.warn(`[market] quote refresh failed: ${error.message}`);
      }
    } finally {
      this.refreshing = false;
      this.market = getMarketState();
    }

    this.broadcast('quotes', this.lightSnapshot());
    this.schedule();
  }

  schedule() {
    if (this.stopped) return;
    const market = this.market;
    const now = Date.now();
    let interval = 15000;
    if (market.status === 'open') interval = 3000;
    else if (market.status === 'pre' || market.status === 'after') interval = 7000;
    if (this.stale) interval = Math.min(interval, 6000);

    let delay = interval;
    if (market.countdownAt) {
      const until = market.countdownAt - now;
      if (until > 0) delay = Math.min(delay, Math.max(1000, until + 400));
      else delay = Math.min(delay, 1000);
    }
    this.timer = setTimeout(() => this.refresh(), delay);
  }

  broadcast(event, data) {
    if (this.clients.size === 0) return;
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.clients) {
      try {
        res.write(frame);
      } catch {
        this.clients.delete(res);
      }
    }
  }

  addClient(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    this.clients.add(res);

    if (this.fetchedAt) {
      res.write(`event: quotes\ndata: ${JSON.stringify(this.lightSnapshot())}\n\n`);
    }

    const cleanup = () => this.clients.delete(res);
    req.on('close', cleanup);
    req.on('error', cleanup);
    res.on('error', cleanup);
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    for (const res of this.clients) {
      try {
        res.end();
      } catch {
        /* ignore */
      }
    }
    this.clients.clear();
  }
}

const feed = new MarketFeed();

// SSE keep-alive so proxies and browsers keep the connection open during quiet hours.
const heartbeat = setInterval(() => {
  for (const res of feed.clients) {
    try {
      res.write(`: hb ${Date.now()}\n\n`);
    } catch {
      feed.clients.delete(res);
    }
  }
}, 15000);
heartbeat.unref?.();

/* ------------------------------------------------------------------ */
/* HTTP helpers                                                        */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }

  if (rel === '/') rel = '/index.html';
  if (rel === '/favicon.ico') {
    res.writeHead(302, { Location: '/assets/favicon.svg' });
    res.end();
    return;
  }

  const filePath = path.resolve(PUBLIC_DIR, '.' + rel);
  const relative = path.relative(PUBLIC_DIR, filePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error('Not a file');
    const ext = path.extname(filePath).toLowerCase();
    const data = await fs.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': ext === '.woff2' ? 'public, max-age=86400' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

async function handleChart(res, url) {
  const symbol = (url.searchParams.get('symbol') || '').toUpperCase();
  const range = (url.searchParams.get('range') || '1D').toUpperCase();

  if (!STOCK_SYMBOLS.has(symbol) || !CHART_RANGES.includes(range)) {
    sendJson(res, 400, { error: 'Unsupported symbol or range.' });
    return;
  }

  if (range === '1D') {
    const quote = feed.bySymbol.get(symbol);
    if (quote) {
      sendJson(res, 200, {
        symbol,
        range,
        points: chartFromQuote(quote),
        baseline: quote.prevClose,
        currency: quote.currency || 'USD',
        fetchedAt: feed.fetchedAt || Date.now(),
      });
      return;
    }
  }

  try {
    const data = await fetchChart(symbol, range);
    sendJson(res, 200, data);
  } catch (error) {
    sendJson(res, 502, { error: 'Chart history is temporarily unavailable.' });
  }
}

/* ------------------------------------------------------------------ */
/* Server                                                              */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const { pathname } = url;

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method not allowed');
      return;
    }

    if (pathname === '/api/market') {
      sendJson(res, 200, feed.snapshot());
      return;
    }

    if (pathname === '/api/stream') {
      if (req.method === 'HEAD') {
        res.writeHead(200);
        res.end();
        return;
      }
      feed.addClient(req, res);
      return;
    }

    if (pathname === '/api/chart') {
      await handleChart(res, url);
      return;
    }

    if (pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        version: APP_VERSION,
        quotes: feed.quotes.length,
        stale: feed.stale,
        fetchedAt: feed.fetchedAt,
        market: feed.market.status,
      });
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'Not found.' });
      return;
    }

    await serveStatic(req, res, pathname);
  } catch (error) {
    console.error('[server] request failed:', error);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal server error');
  }
});

function openBrowser(url) {
  if (NO_OPEN) return;
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    /* opening the browser is a convenience, never fatal */
  }
}

function printBanner(url) {
  const m = getMarketState();
  const lines = [
    '',
    '  OPENBELL · paper exchange',
    `  Version: v${APP_VERSION}`,
    `  Local:   ${url}`,
    `  Market:  ${m.label}${m.reason ? ` (${m.reason})` : ''} · New York time`,
    '  Data:    Yahoo Finance public quotes · paper trading only',
    '  Stop:    Ctrl+C',
    '',
  ];
  console.log(lines.join('\n'));
}

server.on('error', async (error) => {
  if (error.code === 'EADDRINUSE') {
    const url = `http://localhost:${PORT}`;
    try {
      const probe = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
      const body = await probe.json();
      if (probe.ok && body && body.ok) {
        console.log(`OpenBell is already running at ${url} — opening it in your browser.`);
        openBrowser(url);
        process.exit(0);
        return;
      }
    } catch {
      /* fall through to the normal error message */
    }
    console.error(`Port ${PORT} is already in use. Close the other app or run with PORT=3001.`);
    process.exit(1);
  }
  console.error('[server] failed to start:', error.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const url = `http://localhost:${PORT}`;
  printBanner(url);
  feed.refresh();
  openBrowser(url);
});

function shutdown() {
  feed.stop();
  clearInterval(heartbeat);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1200).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
