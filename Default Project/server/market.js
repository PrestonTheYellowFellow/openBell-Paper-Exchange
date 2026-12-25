// Market calendar, live quotes and chart history.
// Data source: Yahoo Finance public chart/spark endpoints (no API key required).

export const STOCKS = [
  { symbol: 'NVDA', name: 'NVIDIA', sector: 'Semiconductors', exchange: 'NASDAQ' },
  { symbol: 'AAPL', name: 'Apple', sector: 'Technology', exchange: 'NASDAQ' },
  { symbol: 'MSFT', name: 'Microsoft', sector: 'Technology', exchange: 'NASDAQ' },
  { symbol: 'AMZN', name: 'Amazon', sector: 'Consumer', exchange: 'NASDAQ' },
  { symbol: 'GOOGL', name: 'Alphabet', sector: 'Communication', exchange: 'NASDAQ' },
  { symbol: 'META', name: 'Meta Platforms', sector: 'Communication', exchange: 'NASDAQ' },
  { symbol: 'TSLA', name: 'Tesla', sector: 'Automotive', exchange: 'NASDAQ' },
  { symbol: 'AVGO', name: 'Broadcom', sector: 'Semiconductors', exchange: 'NASDAQ' },
  { symbol: 'AMD', name: 'AMD', sector: 'Semiconductors', exchange: 'NASDAQ' },
  { symbol: 'NFLX', name: 'Netflix', sector: 'Communication', exchange: 'NASDAQ' },
  { symbol: 'COST', name: 'Costco', sector: 'Consumer', exchange: 'NASDAQ' },
  { symbol: 'JPM', name: 'JPMorgan Chase', sector: 'Financials', exchange: 'NYSE' },
  { symbol: 'V', name: 'Visa', sector: 'Financials', exchange: 'NYSE' },
  { symbol: 'JNJ', name: 'Johnson & Johnson', sector: 'Healthcare', exchange: 'NYSE' },
  { symbol: 'WMT', name: 'Walmart', sector: 'Consumer', exchange: 'NYSE' },
  { symbol: 'XOM', name: 'Exxon Mobil', sector: 'Energy', exchange: 'NYSE' },
];

export const INDICES = [
  { symbol: '^GSPC', name: 'S&P 500', short: 'S&P 500' },
  { symbol: '^IXIC', name: 'Nasdaq Composite', short: 'NASDAQ' },
  { symbol: '^DJI', name: 'Dow Jones', short: 'DOW' },
];

const STOCK_BY_SYMBOL = new Map(STOCKS.map((s) => [s.symbol, s]));
const INDEX_BY_SYMBOL = new Map(INDICES.map((s) => [s.symbol, s]));

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/* ------------------------------------------------------------------ */
/* US Eastern time helpers                                             */
/* ------------------------------------------------------------------ */

const etFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function etParts(date) {
  const out = {};
  for (const part of etFormatter.formatToParts(date)) {
    if (part.type !== 'literal') out[part.type] = Number(part.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
    weekday: new Date(Date.UTC(out.year, out.month - 1, out.day)).getUTCDay(),
  };
}

/** Convert a wall-clock time in America/New_York to a UTC timestamp (ms). */
export function etToUtc(year, month, day, hour, minute) {
  const wallTarget = Date.UTC(year, month - 1, day, hour, minute, 0);
  let offset = 0;
  for (let i = 0; i < 3; i++) {
    const candidate = wallTarget - offset;
    const p = etParts(new Date(candidate));
    const wallSeen = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    offset = wallSeen - candidate;
  }
  return wallTarget - offset;
}

function dateKey(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ */
/* NYSE calendar                                                       */
/* ------------------------------------------------------------------ */

function nthWeekday(year, month, weekday, n) {
  // weekday: 0 = Sunday ... 6 = Saturday
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, month - 1, 1 + offset + (n - 1) * 7));
}

function lastWeekday(year, month, weekday) {
  const last = new Date(Date.UTC(year, month, 0));
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return new Date(Date.UTC(year, month - 1, last.getUTCDate() - offset));
}

function observed(date) {
  const dow = date.getUTCDay();
  const d = new Date(date);
  if (dow === 6) d.setUTCDate(d.getUTCDate() - 1);
  else if (dow === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function easterSunday(year) {
  // Anonymous Gregorian algorithm
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

const holidayCache = new Map();

function holidaysForYear(year) {
  if (holidayCache.has(year)) return holidayCache.get(year);
  const map = new Map();
  const put = (date, name) => map.set(dateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()), name);

  // New Year's Day (observed). Include the next year's observance so a
  // Saturday Jan 1 that closes Friday Dec 31 is captured.
  put(observed(new Date(Date.UTC(year, 0, 1))), "New Year's Day");
  put(observed(new Date(Date.UTC(year + 1, 0, 1))), "New Year's Day");
  put(nthWeekday(year, 1, 1, 3), 'Martin Luther King Jr. Day');
  put(nthWeekday(year, 2, 1, 3), "Washington's Birthday");
  put(addDays(easterSunday(year), -2), 'Good Friday');
  put(lastWeekday(year, 5, 1), 'Memorial Day');
  put(observed(new Date(Date.UTC(year, 5, 19))), 'Juneteenth');
  put(observed(new Date(Date.UTC(year, 6, 4))), 'Independence Day');
  put(nthWeekday(year, 9, 1, 1), 'Labor Day');
  put(nthWeekday(year, 11, 4, 4), 'Thanksgiving Day');
  put(observed(new Date(Date.UTC(year, 11, 25))), 'Christmas Day');

  holidayCache.set(year, map);
  return map;
}

/** Returns the holiday name if the given ET calendar date is an exchange holiday. */
export function holidayName(year, month, day) {
  return holidaysForYear(year).get(dateKey(year, month, day)) || null;
}

/** NYSE early-close days (1:00 PM ET). */
export function earlyCloseName(year, month, day) {
  const key = dateKey(year, month, day);
  if (holidayName(year, month, day)) return null;
  const thanksgiving = nthWeekday(year, 11, 4, 4);
  const blackFriday = addDays(thanksgiving, 1);
  if (key === dateKey(blackFriday.getUTCFullYear(), blackFriday.getUTCMonth() + 1, blackFriday.getUTCDate())) {
    return 'Day after Thanksgiving';
  }
  const christmasEve = new Date(Date.UTC(year, 11, 24));
  const dow = christmasEve.getUTCDay();
  if (dow >= 1 && dow <= 5) {
    if (key === dateKey(year, 12, 24)) return 'Christmas Eve';
  }
  return null;
}

function dayInfo(year, month, day) {
  const holiday = holidayName(year, month, day);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const weekend = dow === 0 || dow === 6;
  const early = weekend || holiday ? null : earlyCloseName(year, month, day);
  const tradingDay = !weekend && !holiday;
  return { key: dateKey(year, month, day), year, month, day, dow, weekend, holiday, early, tradingDay };
}

/** Find the next regular-session open strictly after `ts`. */
function nextOpenAfter(ts, includeToday) {
  const p = etParts(new Date(ts));
  for (let i = 0; i <= 16; i++) {
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day + i));
    const info = dayInfo(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    if (!info.tradingDay) continue;
    const open = etToUtc(info.year, info.month, info.day, 9, 30);
    if (open > ts) return open;
  }
  return null;
}

export function getMarketState(now = new Date()) {
  const ts = now.getTime();
  const p = etParts(now);
  const info = dayInfo(p.year, p.month, p.day);

  let status = 'closed';
  let reason = null;
  let countdownKind = 'open';
  let countdownAt = null;
  let openMs = null;
  let closeMs = null;

  if (info.tradingDay) {
    openMs = etToUtc(p.year, p.month, p.day, 9, 30);
    closeMs = etToUtc(p.year, p.month, p.day, info.early ? 13 : 16, 0);
    const preMs = etToUtc(p.year, p.month, p.day, 4, 0);
    const afterMs = etToUtc(p.year, p.month, p.day, 20, 0);

    if (ts >= openMs && ts < closeMs) {
      status = 'open';
      countdownKind = 'close';
      countdownAt = closeMs;
    } else if (ts >= preMs && ts < openMs) {
      status = 'pre';
      countdownKind = 'open';
      countdownAt = openMs;
    } else if (ts >= closeMs && ts < afterMs) {
      status = 'after';
      countdownKind = 'open';
      countdownAt = nextOpenAfter(ts, false);
      reason = info.early ? info.early : null;
    } else if (ts < preMs) {
      status = 'closed';
      countdownKind = 'open';
      countdownAt = openMs;
      reason = null;
    } else {
      status = 'closed';
      countdownKind = 'open';
      countdownAt = nextOpenAfter(ts, false);
      reason = null;
    }
  } else {
    status = 'closed';
    countdownKind = 'open';
    countdownAt = nextOpenAfter(ts, true);
    reason = info.weekend ? 'Weekend' : info.holiday;
  }

  const labels = {
    open: 'Market open',
    pre: 'Pre-market',
    after: 'After hours',
    closed: 'Market closed',
  };

  return {
    status,
    label: labels[status],
    reason,
    isOpen: status === 'open',
    countdownKind,
    countdownAt,
    nextOpen: status === 'open' ? nextOpenAfter(ts, false) : countdownAt,
    nextClose: status === 'open' ? closeMs : null,
    sessionOpen: openMs,
    sessionClose: closeMs,
    earlyClose: Boolean(info.early),
    isTradingDay: info.tradingDay,
    timezone: 'America/New_York',
    exchangeDate: info.key,
  };
}

/* ------------------------------------------------------------------ */
/* Yahoo Finance access                                                */
/* ------------------------------------------------------------------ */

async function fetchJson(url, timeoutMs = 9000) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'application/json,text/plain,*/*',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const error = new Error(`Yahoo Finance responded ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

function configFor(symbol) {
  if (STOCK_BY_SYMBOL.has(symbol)) return { ...STOCK_BY_SYMBOL.get(symbol), kind: 'stock' };
  if (INDEX_BY_SYMBOL.has(symbol)) return { ...INDEX_BY_SYMBOL.get(symbol), kind: 'index', exchange: 'INDEX' };
  return null;
}

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Fetch one-day quotes + 5-minute sparklines for every tracked symbol in one call. */
export async function fetchQuotes() {
  const symbols = [...STOCKS, ...INDICES].map((s) => s.symbol);
  const url =
    'https://query1.finance.yahoo.com/v7/finance/spark?symbols=' +
    encodeURIComponent(symbols.join(',')) +
    '&range=1d&interval=5m';
  const json = await fetchJson(url);
  const results = json?.spark?.result;
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error('Yahoo Finance returned no quote data');
  }

  const bySymbol = new Map();
  for (const item of results) {
    if (item && item.symbol) bySymbol.set(item.symbol, item);
  }

  const quotes = [];
  for (const symbol of symbols) {
    const cfg = configFor(symbol);
    const item = bySymbol.get(symbol);
    const response = item?.response?.[0];
    const meta = response?.meta;
    if (!cfg || !meta) continue;

    const timestamps = Array.isArray(response.timestamp) ? response.timestamp : [];
    const rawCloses = response?.indicators?.quote?.[0]?.close || [];
    const spark = [];
    for (let i = 0; i < timestamps.length; i++) {
      const close = rawCloses[i];
      if (finite(timestamps[i]) && finite(close) && close > 0) {
        spark.push([timestamps[i], close]);
      }
    }

    let price = meta.regularMarketPrice;
    if (!finite(price) || price <= 0) price = spark.length ? spark[spark.length - 1][1] : null;
    if (!finite(price) || price <= 0) continue;

    let prevClose = meta.previousClose;
    if (!finite(prevClose) || prevClose <= 0) prevClose = meta.chartPreviousClose;
    if (!finite(prevClose) || prevClose <= 0) prevClose = spark.length ? spark[0][1] : price;

    const change = price - prevClose;
    const changePct = prevClose ? (change / prevClose) * 100 : 0;
    const sparkCloses = spark.map((p) => p[1]);

    const quote = {
      ...cfg,
      price,
      prevClose,
      change,
      changePct,
      dayHigh: finite(meta.regularMarketDayHigh) ? meta.regularMarketDayHigh : Math.max(...sparkCloses, price),
      dayLow: finite(meta.regularMarketDayLow) ? meta.regularMarketDayLow : Math.min(...sparkCloses, price),
      week52High: finite(meta.fiftyTwoWeekHigh) ? meta.fiftyTwoWeekHigh : null,
      week52Low: finite(meta.fiftyTwoWeekLow) ? meta.fiftyTwoWeekLow : null,
      volume: finite(meta.regularMarketVolume) ? meta.regularMarketVolume : null,
      currency: meta.currency || 'USD',
      marketTime: finite(meta.regularMarketTime) ? meta.regularMarketTime * 1000 : Date.now(),
      spark,
    };
    quotes.push(quote);
  }

  if (quotes.length === 0) throw new Error('No usable quotes were returned');
  return quotes;
}

export function lightQuote(quote) {
  const { spark, ...light } = quote;
  return light;
}

/* ------------------------------------------------------------------ */
/* Chart history with a small in-memory cache                          */
/* ------------------------------------------------------------------ */

const RANGE_CONFIG = {
  '1D': { range: '1d', interval: '5m', ttl: 15000 },
  '5D': { range: '5d', interval: '30m', ttl: 30000 },
  '1M': { range: '1mo', interval: '60m', ttl: 120000 },
  '6M': { range: '6mo', interval: '1d', ttl: 300000 },
  '1Y': { range: '1y', interval: '1d', ttl: 300000 },
};

export const CHART_RANGES = Object.keys(RANGE_CONFIG);
const chartCache = new Map();
const chartInflight = new Map();

export async function fetchChart(symbol, rangeKey) {
  const cfg = STOCK_BY_SYMBOL.get(symbol);
  const rc = RANGE_CONFIG[rangeKey];
  if (!cfg || !rc) throw new Error('Unsupported chart request');

  const key = `${symbol}:${rangeKey}`;
  const cached = chartCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < rc.ttl) return cached.data;

  if (chartInflight.has(key)) return chartInflight.get(key);

  const promise = (async () => {
    try {
      const url =
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
        `?range=${rc.range}&interval=${rc.interval}&includePrePost=false`;
      const json = await fetchJson(url);
      const result = json?.chart?.result?.[0];
      const meta = result?.meta;
      const timestamps = result?.timestamp || [];
      const closes = result?.indicators?.quote?.[0]?.close || [];
      const points = [];
      for (let i = 0; i < timestamps.length; i++) {
        if (finite(timestamps[i]) && finite(closes[i])) points.push([timestamps[i] * 1000, closes[i]]);
      }
      if (!result || points.length < 2) throw new Error('Not enough chart history');

      let baseline;
      if (rangeKey === '1D') {
        baseline = finite(meta?.previousClose) ? meta.previousClose : finite(meta?.chartPreviousClose) ? meta.chartPreviousClose : points[0][1];
      } else if (rangeKey === '5D') {
        baseline = finite(meta?.chartPreviousClose) ? meta.chartPreviousClose : points[0][1];
      } else {
        baseline = points[0][1];
      }

      const data = {
        symbol,
        range: rangeKey,
        points,
        baseline,
        currency: meta?.currency || 'USD',
        fetchedAt: Date.now(),
      };
      chartCache.set(key, { fetchedAt: Date.now(), data });
      return data;
    } catch (error) {
      if (cached) return cached.data;
      throw error;
    } finally {
      chartInflight.delete(key);
    }
  })();

  chartInflight.set(key, promise);
  return promise;
}

/** 1D chart derived from the live quote cache. */
export function chartFromQuote(quote) {
  const points = (quote.spark || []).map(([t, c]) => [t * 1000, c]);
  if (points.length >= 2) return points;
  const now = Date.now();
  return [
    [now - 3600000, quote.prevClose],
    [now, quote.price],
  ];
}
