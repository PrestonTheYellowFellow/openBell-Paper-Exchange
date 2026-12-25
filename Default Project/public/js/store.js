/* Game state: persistence, order logic, portfolio math, ranks and goals. */

import { clamp, etDateKey, uid } from './util.js';

export const STORAGE_KEY = 'openbell:v1';
export const STARTING_CASH = 100000;
export const TRADE_XP = 10;
const MAX_TRANSACTIONS = 150;
const EPS = 1e-7;

export const RANKS = [
  { name: 'Rookie', min: 0 },
  { name: 'Apprentice', min: 75 },
  { name: 'Trader', min: 200 },
  { name: 'Analyst', min: 400 },
  { name: 'Portfolio Manager', min: 650 },
  { name: 'Market Wizard', min: 950 },
];

export const ACHIEVEMENTS = [
  {
    id: 'first_trade',
    title: 'First move',
    desc: 'Complete your first trade.',
    xp: 50,
  },
  {
    id: 'limit_order',
    title: 'Patience pays',
    desc: 'Place a limit order.',
    xp: 40,
  },
  {
    id: 'five_trades',
    title: 'Active trader',
    desc: 'Complete five trades.',
    xp: 75,
  },
  {
    id: 'diversified',
    title: 'Spread the risk',
    desc: 'Hold five different stocks at once.',
    xp: 100,
  },
  {
    id: 'in_the_green',
    title: 'In the green',
    desc: 'Grow total equity above $100,000.',
    xp: 75,
  },
  {
    id: 'profit_taken',
    title: 'Locked in',
    desc: 'Sell a position for a realized profit.',
    xp: 75,
  },
  {
    id: 'beat_the_street',
    title: 'Beat the Street',
    desc: 'Outperform the S&P 500 since you started.',
    xp: 150,
  },
];

export function uidFor(kind) {
  return uid(kind);
}

/* --------------------------- persistence --------------------------- */

function storage() {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function createInitialState({ onboarded = false, sp500 = null, now = Date.now() } = {}) {
  return {
    version: 1,
    onboarded: Boolean(onboarded),
    createdAt: now,
    cash: STARTING_CASH,
    holdings: {},
    orders: [],
    transactions: [],
    realizedPnl: 0,
    xp: 0,
    achievements: {},
    stats: { trades: 0, limitOrders: 0, profitableSells: 0, volumeTraded: 0 },
    start: { ts: now, equity: STARTING_CASH, sp500: Number.isFinite(sp500) ? sp500 : null, date: etDateKey(now) },
    day: { date: etDateKey(now), baseline: STARTING_CASH },
    selected: 'NVDA',
  };
}

/** Make sure a persisted state has every field, even after an older version. */
export function normalizeState(input) {
  const base = createInitialState({ now: Date.now(), onboarded: true });
  if (!input || typeof input !== 'object') return base;

  const state = { ...base, ...input };
  state.version = 1;
  state.onboarded = Boolean(input.onboarded);
  state.cash = Number.isFinite(Number(input.cash)) ? Number(input.cash) : STARTING_CASH;
  state.realizedPnl = Number.isFinite(Number(input.realizedPnl)) ? Number(input.realizedPnl) : 0;
  state.xp = Number.isFinite(Number(input.xp)) ? Math.max(0, Number(input.xp)) : 0;
  state.holdings = {};
  if (input.holdings && typeof input.holdings === 'object') {
    for (const [symbol, h] of Object.entries(input.holdings)) {
      const qty = Math.floor(Number(h?.qty));
      const avgCost = Number(h?.avgCost);
      if (qty > 0 && Number.isFinite(avgCost) && avgCost > 0) {
        state.holdings[symbol] = { qty, avgCost, openedAt: Number(h.openedAt) || Date.now() };
      }
    }
  }
  state.orders = Array.isArray(input.orders)
    ? input.orders
        .filter(
          (o) =>
            o &&
            typeof o.symbol === 'string' &&
            (o.side === 'buy' || o.side === 'sell') &&
            Math.floor(Number(o.qty)) > 0 &&
            Number.isFinite(Number(o.limitPrice)) &&
            Number(o.limitPrice) > 0,
        )
        .map((o) => ({
          id: String(o.id || uid('ord')),
          symbol: o.symbol,
          side: o.side,
          qty: Math.floor(Number(o.qty)),
          limitPrice: Number(o.limitPrice),
          createdAt: Number(o.createdAt) || Date.now(),
        }))
    : [];
  state.transactions = Array.isArray(input.transactions)
    ? input.transactions.filter((t) => t && typeof t.symbol === 'string').slice(0, MAX_TRANSACTIONS)
    : [];
  state.achievements = {};
  if (input.achievements && typeof input.achievements === 'object') {
    for (const [id, ts] of Object.entries(input.achievements)) {
      if (ACHIEVEMENTS.some((a) => a.id === id)) state.achievements[id] = Number(ts) || Date.now();
    }
  }
  state.stats = {
    trades: Math.max(0, Math.floor(Number(input.stats?.trades) || 0)),
    limitOrders: Math.max(0, Math.floor(Number(input.stats?.limitOrders) || 0)),
    profitableSells: Math.max(0, Math.floor(Number(input.stats?.profitableSells) || 0)),
    volumeTraded: Math.max(0, Number(input.stats?.volumeTraded) || 0),
  };
  state.start = {
    ts: Number(input.start?.ts) || Date.now(),
    equity: Number.isFinite(Number(input.start?.equity)) ? Number(input.start.equity) : STARTING_CASH,
    sp500: Number.isFinite(Number(input.start?.sp500)) ? Number(input.start.sp500) : null,
    date: input.start?.date || etDateKey(Number(input.start?.ts) || Date.now()),
  };
  state.day = {
    date: input.day?.date || etDateKey(Date.now()),
    baseline: Number.isFinite(Number(input.day?.baseline))
      ? Number(input.day.baseline)
      : STARTING_CASH + Object.values(state.holdings).reduce((sum, h) => sum + h.qty * h.avgCost, 0),
  };
  state.selected = typeof input.selected === 'string' ? input.selected : 'NVDA';
  return state;
}

export function loadState() {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveState(state) {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState() {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/* --------------------------- quote helpers ------------------------- */

export function getQuote(bySymbol, symbol) {
  if (!bySymbol) return undefined;
  if (bySymbol instanceof Map) return bySymbol.get(symbol);
  return bySymbol[symbol];
}

/* --------------------------- order math ---------------------------- */

export function reservations(state) {
  let cash = 0;
  const shares = new Map();
  for (const order of state.orders || []) {
    if (order.side === 'buy') {
      cash += order.qty * order.limitPrice;
    } else {
      shares.set(order.symbol, (shares.get(order.symbol) || 0) + order.qty);
    }
  }
  return { cash, shares };
}

export function buyingPower(state) {
  return Math.max(0, state.cash - reservations(state).cash);
}

export function availableShares(state, symbol) {
  const held = state.holdings[symbol]?.qty || 0;
  return Math.max(0, held - (reservations(state).shares.get(symbol) || 0));
}

/**
 * Validate an order against current cash, reserved cash and reserved shares.
 * Returns details about whether a limit order would execute immediately.
 */
export function validateOrder(state, quote, { side, type, qty, limitPrice }) {
  if (!quote) return { ok: false, error: 'No live quote for this stock yet.' };
  const quantity = Number(qty);
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, error: 'Enter at least 1 share.' };
  }

  if (type === 'market') {
    const price = quote.price;
    const total = quantity * price;
    if (side === 'buy') {
      if (total > buyingPower(state) + EPS) return { ok: false, error: 'Not enough buying power.' };
    } else if (quantity > availableShares(state, quote.symbol)) {
      const avail = availableShares(state, quote.symbol);
      return {
        ok: false,
        error: avail === 0 ? `You don't own any ${quote.symbol} to sell.` : `You can sell up to ${avail} share${avail === 1 ? '' : 's'}.`,
      };
    }
    return { ok: true, fillNow: true, fillPrice: price, total, error: '' };
  }

  const limit = Number(limitPrice);
  if (!Number.isFinite(limit) || limit <= 0) {
    return { ok: false, error: 'Enter a valid limit price.' };
  }

  if (side === 'buy') {
    const marketable = limit >= quote.price - EPS;
    const fillPrice = marketable ? quote.price : limit;
    if (quantity * fillPrice > buyingPower(state) + EPS) {
      return { ok: false, error: 'Not enough buying power.' };
    }
    return { ok: true, fillNow: marketable, fillPrice, total: quantity * fillPrice, error: '' };
  }

  const avail = availableShares(state, quote.symbol);
  if (quantity > avail) {
    return {
      ok: false,
      error: avail === 0 ? `You don't own any ${quote.symbol} to sell.` : `You can sell up to ${avail} share${avail === 1 ? '' : 's'}.`,
    };
  }
  const marketable = limit <= quote.price + EPS;
  const fillPrice = marketable ? quote.price : limit;
  return { ok: true, fillNow: marketable, fillPrice, total: quantity * fillPrice, error: '' };
}

/**
 * Execute a fill (mutates state). Adds trade XP, updates cost basis and
 * realized P&L, and records the transaction at the top of the ledger.
 */
export function applyFill(state, { symbol, side, qty, price, orderType = 'market', ts = Date.now() }) {
  const quantity = Math.floor(Number(qty));
  const fillPrice = Number(price);
  if (!(quantity >= 1) || !(fillPrice > 0)) throw new Error('Invalid fill.');
  const total = quantity * fillPrice;

  let transaction;
  if (side === 'buy') {
    if (state.cash + 1e-6 < total) throw new Error('Not enough buying power.');
    const existing = state.holdings[symbol];
    if (existing) {
      const newQty = existing.qty + quantity;
      existing.avgCost = (existing.avgCost * existing.qty + total) / newQty;
      existing.qty = newQty;
    } else {
      state.holdings[symbol] = { qty: quantity, avgCost: fillPrice, openedAt: ts };
    }
    state.cash -= total;
    transaction = {
      id: uid('txn'),
      type: 'buy',
      symbol,
      qty: quantity,
      price: fillPrice,
      total,
      orderType,
      ts,
      realizedPnl: 0,
    };
  } else {
    const existing = state.holdings[symbol];
    if (!existing || existing.qty < quantity) throw new Error('Not enough shares to sell.');
    const realizedPnl = (fillPrice - existing.avgCost) * quantity;
    existing.qty -= quantity;
    if (existing.qty === 0) delete state.holdings[symbol];
    state.cash += total;
    state.realizedPnl += realizedPnl;
    if (realizedPnl > 0.005) state.stats.profitableSells += 1;
    transaction = {
      id: uid('txn'),
      type: 'sell',
      symbol,
      qty: quantity,
      price: fillPrice,
      total,
      orderType,
      ts,
      realizedPnl,
    };
  }

  state.stats.trades += 1;
  state.stats.volumeTraded += total;
  state.xp += TRADE_XP;
  state.transactions.unshift(transaction);
  if (state.transactions.length > MAX_TRANSACTIONS) state.transactions.length = MAX_TRANSACTIONS;
  return transaction;
}

/** Add a resting limit order; reserves cash / shares implicitly via state.orders. */
export function addLimitOrder(state, { symbol, side, qty, limitPrice, ts = Date.now() }) {
  const order = {
    id: uid('ord'),
    symbol,
    side,
    qty: Math.floor(qty),
    limitPrice: Number(limitPrice),
    createdAt: ts,
  };
  state.orders.push(order);
  state.stats.limitOrders += 1;
  return order;
}

export function cancelOrder(state, id) {
  const index = state.orders.findIndex((o) => o.id === id);
  if (index === -1) return null;
  const [order] = state.orders.splice(index, 1);
  return order;
}

/**
 * Check every resting limit order against the latest quotes. Fills executes
 * at the limit or better (if the market gapped through the limit).
 */
export function processOpenOrders(state, bySymbol, ts = Date.now()) {
  if (!state.orders.length) return [];
  const filled = [];
  const remaining = [];
  for (const order of state.orders) {
    const quote = getQuote(bySymbol, order.symbol);
    let fillPrice = null;
    if (quote) {
      if (order.side === 'buy' && quote.price <= order.limitPrice + EPS) {
        fillPrice = Math.min(order.limitPrice, quote.price);
      } else if (order.side === 'sell' && quote.price >= order.limitPrice - EPS) {
        fillPrice = Math.max(order.limitPrice, quote.price);
      }
    }
    if (fillPrice == null) {
      remaining.push(order);
      continue;
    }
    try {
      const txn = applyFill(state, {
        symbol: order.symbol,
        side: order.side,
        qty: order.qty,
        price: fillPrice,
        orderType: 'limit',
        ts,
      });
      filled.push({ order, txn, fillPrice });
    } catch {
      // Should not happen thanks to reservations, but never lose an order.
      remaining.push(order);
    }
  }
  if (filled.length) state.orders = remaining;
  return filled;
}

/* --------------------------- portfolio ----------------------------- */

/**
 * Compute every portfolio number from live quotes.
 * `bySymbol` may be a Map or a plain object keyed by symbol.
 */
export function computeMetrics(state, bySymbol) {
  const positions = [];
  let holdingsValue = 0;
  let unrealizedPnl = 0;

  for (const [symbol, holding] of Object.entries(state.holdings)) {
    const quote = getQuote(bySymbol, symbol);
    const price = quote ? quote.price : holding.avgCost;
    const prevClose = quote ? quote.prevClose : holding.avgCost;
    const value = holding.qty * price;
    const cost = holding.qty * holding.avgCost;
    const pnl = value - cost;
    const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
    holdingsValue += value;
    unrealizedPnl += pnl;
    positions.push({
      symbol,
      name: quote?.name || symbol,
      qty: holding.qty,
      avgCost: holding.avgCost,
      price,
      prevClose,
      value,
      cost,
      pnl,
      pnlPct,
      dayChange: holding.qty * (price - prevClose),
      dayChangePct: prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0,
    });
  }
  positions.sort((a, b) => b.value - a.value);

  const startEquity = Number(state.start?.equity) || STARTING_CASH;
  const equity = state.cash + holdingsValue;
  const totalReturn = equity - startEquity;
  const totalReturnPct = startEquity > 0 ? (totalReturn / startEquity) * 100 : 0;
  const dayBaseline = Number.isFinite(state.day?.baseline) ? state.day.baseline : startEquity;
  const dayChange = equity - dayBaseline;
  const dayChangePct = dayBaseline > 0 ? (dayChange / dayBaseline) * 100 : 0;

  const spQuote = getQuote(bySymbol, '^GSPC');
  const spStart = Number(state.start?.sp500);
  const hasBenchmark = Boolean(spQuote) && Number.isFinite(spStart) && spStart > 0;
  const benchmarkPct = hasBenchmark ? ((spQuote.price - spStart) / spStart) * 100 : 0;
  const alpha = totalReturnPct - benchmarkPct;

  const reserved = reservations(state);
  const reservedSellValue = Object.values(state.holdings).reduce((sum, h) => sum + h.qty * h.avgCost, 0);

  return {
    cash: state.cash,
    holdingsValue,
    equity,
    totalReturn,
    totalReturnPct,
    dayChange,
    dayChangePct,
    unrealizedPnl,
    realizedPnl: state.realizedPnl || 0,
    investedPct: equity > 0 ? (holdingsValue / equity) * 100 : 0,
    positions,
    hasBenchmark,
    benchmarkPct,
    alpha,
    reservedCash: reserved.cash,
    buyingPower: Math.max(0, state.cash - reserved.cash),
    _reservedSellCost: reservedSellValue,
  };
}

/**
 * Roll the "today" baseline when the ET calendar date changes. The new
 * baseline values holdings at their previous close so overnight gaps count.
 */
export function rollDayIfNeeded(state, bySymbol, now = Date.now()) {
  const today = etDateKey(now);
  if (state.day?.date === today) return false;
  let baseline = state.cash;
  for (const [symbol, holding] of Object.entries(state.holdings)) {
    const quote = getQuote(bySymbol, symbol);
    baseline += holding.qty * (quote ? quote.prevClose : holding.avgCost);
  }
  state.day = { date: today, baseline };
  return true;
}

/* --------------------------- progression --------------------------- */

export function getRank(xp) {
  const value = Math.max(0, Number(xp) || 0);
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (value >= RANKS[i].min) index = i;
  }
  const current = RANKS[index];
  const next = RANKS[index + 1] || null;
  const span = next ? next.min - current.min : 1;
  const progress = next ? clamp((value - current.min) / span, 0, 1) : 1;
  return {
    current,
    next,
    index,
    progress,
    xpInto: value - current.min,
    xpForLevel: span,
    xpToNext: next ? Math.max(0, next.min - value) : 0,
    isMax: !next,
  };
}

/**
 * Award any goals whose conditions are now met. Returns the newly unlocked
 * achievement definitions (in list order) so the UI can celebrate them.
 */
export function evaluateAchievements(state, metrics, ts = Date.now()) {
  const unlocked = [];
  const unlock = (id) => {
    if (state.achievements[id]) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    state.achievements[id] = ts;
    state.xp += def.xp;
    unlocked.push(def);
  };

  const trades = state.stats.trades || 0;
  if (trades >= 1) unlock('first_trade');
  if ((state.stats.limitOrders || 0) >= 1) unlock('limit_order');
  if (trades >= 5) unlock('five_trades');
  if (Object.keys(state.holdings).length >= 5) unlock('diversified');
  if (trades >= 1 && metrics.totalReturn > 0.005) unlock('in_the_green');
  if ((state.stats.profitableSells || 0) >= 1) unlock('profit_taken');
  if (trades >= 1 && metrics.hasBenchmark && metrics.alpha > 0.005) unlock('beat_the_street');

  return unlocked;
}

/** Convenience for tests and reset flows. */
export function resetState({ keepOnboarded = true, sp500 = null, now = Date.now() } = {}) {
  return createInitialState({ onboarded: keepOnboarded, sp500, now });
}

/** Returns the open orders for one symbol (used for hint labels). */
export function ordersForSymbol(state, symbol) {
  return (state.orders || []).filter((o) => o.symbol === symbol);
}
