/* OpenBell front-end controller: quote feed, order ticket, portfolio and game loop. */

import { fetchMarket, fetchChart, connectStream } from './api.js';
import { PriceChart, sparkSvg } from './chart.js';
import { initUI } from './ui.js';
import {
  $,
  $$,
  reduceMotion,
  round2,
  dirOf,
  fmtUSD,
  fmtSignedUSD,
  fmtNum,
  fmtSignedPct,
  fmtPct,
  fmtVolume,
  clamp,
  escapeHtml,
  etDateKey,
  fmtTimeEt,
  fmtWeekdayEt,
  fmtLongDateEt,
  fmtTradeWhen,
  fmtCountdown,
  animateNumber,
  setNumber,
  flashClass,
  stagger,
} from './util.js';
import {
  STARTING_CASH,
  ACHIEVEMENTS,
  createInitialState,
  loadState,
  saveState,
  buyingPower,
  availableShares,
  validateOrder,
  applyFill,
  addLimitOrder,
  cancelOrder,
  processOpenOrders,
  computeMetrics,
  rollDayIfNeeded,
  getRank,
  evaluateAchievements,
  resetState,
} from './store.js';

/* ----------------------------- constants ---------------------------- */

const ICONS = {
  arrow:
    '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h11M10.5 5.5 15 10l-4.5 4.5"/></svg>',
  check:
    '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 10.5 3.7 3.7 7.3-8.4"/></svg>',
  info:
    '<svg viewBox="0 0 18 18" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="7.2"/><path d="M9 8.2v4"/><circle cx="9" cy="5.6" r="0.7" fill="currentColor" stroke="none"/></svg>',
  alert:
    '<svg viewBox="0 0 18 18" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2.6 16 15H2L9 2.6Z"/><path d="M9 7.2v3.6"/><circle cx="9" cy="12.9" r="0.6" fill="currentColor" stroke="none"/></svg>',
  x14:
    '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>',
  x16:
    '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>',
  clock:
    '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.2"/><path d="M10 6.2V10l2.6 1.7"/></svg>',
  award:
    '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="7.6" r="4.6"/><path d="m6.8 11.4-1.3 5 4.5-2.3 4.5 2.3-1.3-5"/></svg>',
  crown:
    '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5 6.4 9l3.6-5 3.6 5L17 6.5l-1.6 8.2H4.6L3 6.5Z"/><path d="M4.6 17h10.8"/></svg>',
  sparkles:
    '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.8 9.6 7 13.8 8.6 9.6 10.2 8 14.4 6.4 10.2 2.2 8.6 6.4 7 8 2.8Z"/><path d="m15 11.6.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z"/></svg>',
  refresh:
    '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 10a6 6 0 1 1-1.8-4.3"/><path d="M16 3.6v3.2h-3.2"/></svg>',
  upRight:
    '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14 14 6M7.5 6H14v6.5"/></svg>',
  downLeft:
    '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6 6 14M12.5 14H6V7.5"/></svg>',
  receipt:
    '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4v-17Z"/><path d="M9 8.5h6M9 12h6M9 15.5h3.5"/></svg>',
  candles:
    '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4v3M8 14v6M16 4v3.5M16 14.5V20"/><rect x="5.6" y="7" width="4.8" height="7" rx="1.2"/><rect x="13.6" y="7.5" width="4.8" height="6" rx="1.2"/></svg>',
};

const RANGE_META = {
  '1D': { baseline: 'vs prev close', foot: 'today’s session · 5-min bars', nav: '1 day' },
  '5D': { baseline: 'past 5 days', foot: '5 days · 30-min bars', nav: '5 days' },
  '1M': { baseline: 'past month', foot: '1 month · hourly bars', nav: '1 month' },
  '6M': { baseline: 'past 6 months', foot: '6 months · daily close', nav: '6 months' },
  '1Y': { baseline: 'past year', foot: '1 year · daily close', nav: '1 year' },
};
const RANGE_ORDER = ['1D', '5D', '1M', '6M', '1Y'];
const MAX_QTY = 9999999;

/* ------------------------------ DOM cache --------------------------- */

const el = {
  app: $('#app'),
  nav: $('.main-nav'),
  navItems: $$('.main-nav .nav-item'),
  navThumb: $('.main-nav .nav-thumb'),
  navBadge: $('#navBadge'),
  marketPill: $('#marketPill'),
  marketLabel: $('#marketLabel'),
  marketSub: $('#marketSub'),
  topEquity: $('#topEquity'),
  topDayChange: $('#topDayChange'),
  helpBtn: $('#helpBtn'),
  tapeTrack: $('#tapeTrack'),
  viewTrade: $('#viewTrade'),
  viewPortfolio: $('#viewPortfolio'),
  viewSettings: $('#viewSettings'),
  liveChip: $('#liveChip'),
  liveText: $('#liveText'),
  watchSearch: $('#watchSearch'),
  watchList: $('#watchList'),
  watchEmpty: $('#watchEmpty'),
  stockSymbol: $('#stockSymbol'),
  stockName: $('#stockName'),
  stockMeta: $('#stockMeta'),
  bigPrice: $('#bigPrice'),
  mainChange: $('#mainChange'),
  priceSub: $('#priceSub'),
  rangeTabs: $('#rangeTabs'),
  chartLegend: $('#chartLegend'),
  chartReturn: $('#chartReturn'),
  chartBaselineLabel: $('#chartBaselineLabel'),
  chartStage: $('#chartStage'),
  chartFootLeft: $('#chartFootLeft'),
  chartFootRight: $('#chartFootRight'),
  statsRow: $('#statsRow'),
  ticket: $('.ticket'),
  ticketSymbol: $('#ticketSymbol'),
  sideToggle: $('#sideToggle'),
  typeToggle: $('#typeToggle'),
  qtyHint: $('#qtyHint'),
  qtyMinus: $('#qtyMinus'),
  qtyPlus: $('#qtyPlus'),
  qtyInput: $('#qtyInput'),
  quickRow: $('#quickRow'),
  limitWrap: $('#limitWrap'),
  limitInput: $('#limitInput'),
  limitHint: $('#limitHint'),
  estPriceLabel: $('#estPriceLabel'),
  estPrice: $('#estPrice'),
  estTotalLabel: $('#estTotalLabel'),
  estTotal: $('#estTotal'),
  tradeBtn: $('#tradeBtn'),
  tradeBtnText: $('#tradeBtnText'),
  tradeBtnIcon: $('#tradeBtnIcon'),
  ticketNote: $('#ticketNote'),
  positionCard: $('#positionCard'),
  tradeOrdersCard: $('#tradeOrdersCard'),
  pfTotalPill: $('#pfTotalPill'),
  pfEquity: $('#pfEquity'),
  pfDayPill: $('#pfDayPill'),
  pfUnrealizedPill: $('#pfUnrealizedPill'),
  pfRealizedPill: $('#pfRealizedPill'),
  pfInvested: $('#pfInvested'),
  pfCash: $('#pfCash'),
  allocInvested: $('#allocInvested'),
  allocCash: $('#allocCash'),
  allocNote: $('#allocNote'),
  alphaPill: $('#alphaPill'),
  benchSub: $('#benchSub'),
  raceYouPct: $('#raceYouPct'),
  raceSpPct: $('#raceSpPct'),
  raceYouBar: $('#raceYouBar'),
  raceSpBar: $('#raceSpBar'),
  raceLeft: $('#raceLeft'),
  raceRight: $('#raceRight'),
  posCount: $('#posCount'),
  addTradeBtn: $('#addTradeBtn'),
  positionsWrap: $('#positionsWrap'),
  activityToggle: $('#activityToggle'),
  activityList: $('#activityList'),
  rankName: $('#rankName'),
  rankXp: $('#rankXp'),
  rankProgress: $('#rankProgress'),
  rankBar: $('#rankBar'),
  rankNext: $('#rankNext'),
  goalsCount: $('#goalsCount'),
  goalsList: $('#goalsList'),
  pfOrdersCard: $('#pfOrdersCard'),
  howToBtn: $('#howToBtn'),
  resetBtn: $('#resetBtn'),
  toasts: $('#toasts'),
  srAnnouncer: $('#srAnnouncer'),
  introOverlay: $('#introOverlay'),
  introBackdrop: $('#introBackdrop'),
  introClose: $('#introClose'),
  introCta: $('#introCta'),
  introCtaText: $('#introCtaText'),
  introCard: $('.intro-card'),
  resetOverlay: $('#resetOverlay'),
  resetBackdrop: $('#resetBackdrop'),
  resetCancel: $('#resetCancel'),
  resetConfirm: $('#resetConfirm'),
};

/* ----------------------------- app state ---------------------------- */

let state = createInitialState({ onboarded: false });
let quotes = new Map();
let sparks = new Map();
let stockMeta = [];
let indexMeta = [];
let market = null;
let feedMeta = { fetchedAt: 0, stale: false, error: null };
let serverOffset = 0;
let lastMarketFetch = 0;
let refreshingMarket = null;
let stream = null;
let streamStatus = 'connecting';
let hasSnapshot = false;
let bootFailed = false;

let selected = 'NVDA';
let currentView = 'trade';
let chartRange = '1D';
let chart = null;
let chartReqId = 0;
let chartSig = '';
const chartCache = new Map();

let tx = { side: 'buy', type: 'market', qty: '1', limit: '' };
let trading = false;
let tradeSuccess = null;
let successTimer = null;
let btnIcon = 'arrow';

let watchFilter = '';
let watchBuilt = false;
let tapeBuilt = false;
let activityExpanded = false;

let pfMounted = false;
let lastPosSig = '';
let lastActSig = '';
let lastOrdersSig = '';
let lastGoalsSig = '';

let modalState = null;
let storageWarned = false;
let tickTimer = null;

/* ------------------------------ helpers ----------------------------- */

const now = () => Date.now() + serverOffset;

function currentSp500() {
  const q = quotes.get('^GSPC');
  return q && Number.isFinite(q.price) ? q.price : null;
}

function fmtLimitPrice(price) {
  const v = Math.max(0.01, Math.round(Number(price) * 100) / 100);
  return v.toFixed(2);
}

function parseQty(value) {
  const digits = String(value ?? '').replace(/[^\d]/g, '');
  if (!digits) return 0;
  const n = parseInt(digits, 10);
  return Number.isFinite(n) ? Math.min(n, MAX_QTY) : 0;
}

function sanitizeQtyInput(raw) {
  return String(raw ?? '')
    .replace(/[^\d]/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 7);
}

function parseLimit(value) {
  const s = String(value ?? '').trim();
  if (!s || s === '.') return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function sanitizeLimitInput(raw) {
  let s = String(raw ?? '').replace(/[^\d.]/g, '');
  const dot = s.indexOf('.');
  if (dot !== -1) s = `${s.slice(0, dot + 1)}${s.slice(dot + 1).replace(/\./g, '')}`;
  const [whole, dec] = s.split('.');
  const w = (whole || '').replace(/^0+(?=\d)/, '').slice(0, 6);
  if (dec !== undefined) return `${w || '0'}.${dec.slice(0, 2)}`;
  return w;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function persist() {
  const ok = saveState(state);
  if (!ok && !storageWarned) {
    storageWarned = true;
    if (state.onboarded) {
      toast({
        kind: 'alert',
        icon: 'alert',
        title: 'Progress won’t be saved',
        body: 'This browser is blocking local storage. You can keep playing, but your portfolio resets when you reload.',
        ttl: 6500,
      });
    }
  }
  return ok;
}

function announce(message) {
  if (!el.srAnnouncer) return;
  el.srAnnouncer.textContent = '';
  window.setTimeout(() => {
    el.srAnnouncer.textContent = message;
  }, 30);
}

/* ------------------------------- toasts ----------------------------- */

function toast({ kind = 'neutral', icon = 'info', title, body = '', tag = '', ttl = 5200 }) {
  const node = document.createElement('div');
  node.className = `toast ${kind}`;
  node.setAttribute('role', 'status');
  node.innerHTML = `
    <span class="toast-icon" aria-hidden="true">${ICONS[icon] || ICONS.info}</span>
    <div class="toast-copy">
      <p class="toast-title">${escapeHtml(title)}${tag ? ` <span class="toast-tag">${escapeHtml(tag)}</span>` : ''}</p>
      ${body ? `<p class="toast-body">${body}</p>` : ''}
    </div>
    <button type="button" class="toast-close" aria-label="Dismiss notification">${ICONS.x14}</button>`;
  el.toasts.appendChild(node);
  // Keep the stack compact on phones so notifications never bury the ticket.
  const maxToasts = window.innerWidth <= 760 ? 2 : 4;
  while (el.toasts.children.length > maxToasts) el.toasts.firstElementChild?.remove();

  let gone = false;
  let timer = null;
  const dismiss = () => {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), reduceMotion() ? 0 : 230);
  };
  timer = setTimeout(dismiss, ttl);
  node.querySelector('.toast-close')?.addEventListener('click', dismiss);
  return dismiss;
}

/* --------------------------- quote feed layer ----------------------- */

function ensureConfig(payload) {
  if (stockMeta.length) return;
  const cfg = payload?.config;
  if (cfg && Array.isArray(cfg.stocks) && cfg.stocks.length) {
    stockMeta = cfg.stocks.map((s) => ({ ...s }));
    indexMeta = Array.isArray(cfg.indices) ? cfg.indices.map((s) => ({ ...s })) : [];
    return;
  }
  const list = Array.isArray(payload?.quotes) ? payload.quotes.filter((q) => q && q.symbol) : [];
  if (!list.length) return;
  stockMeta = list
    .filter((q) => q.kind !== 'index' && !q.symbol.startsWith('^'))
    .map((q) => ({ symbol: q.symbol, name: q.name || q.symbol, sector: q.sector || '', exchange: q.exchange || 'US' }));
  indexMeta = list
    .filter((q) => q.kind === 'index' || q.symbol.startsWith('^'))
    .map((q) => ({ symbol: q.symbol, name: q.name || q.symbol, short: q.short || q.name || q.symbol }));
}

function validateSelection() {
  if (!stockMeta.length) return;
  if (!stockMeta.some((s) => s.symbol === selected)) selected = stockMeta[0].symbol;
  if (state.selected !== selected) state.selected = selected;
}

function ensureStartReference() {
  if (!state.start) return false;
  if (state.start.sp500 == null) {
    const sp = currentSp500();
    if (sp != null) {
      state.start.sp500 = sp;
      return true;
    }
  }
  return false;
}

function applySnapshot(payload, source) {
  if (!payload || typeof payload !== 'object') return;
  if (Number.isFinite(Number(payload.serverTime))) serverOffset = Number(payload.serverTime) - Date.now();
  if (source !== 'stream') lastMarketFetch = Date.now();
  if (Number.isFinite(Number(payload.fetchedAt)) && Number(payload.fetchedAt) > 0) feedMeta.fetchedAt = Number(payload.fetchedAt);
  feedMeta.stale = Boolean(payload.stale);
  feedMeta.error = payload.error || null;
  if (payload.market && typeof payload.market === 'object') market = payload.market;
  ensureConfig(payload);

  const list = Array.isArray(payload.quotes) ? payload.quotes : [];
  const first = !hasSnapshot;
  const changed = new Set();
  const moves = new Map();
  const added = new Set();
  const sparkUpdated = new Set();

  for (const raw of list) {
    if (!raw || typeof raw.symbol !== 'string' || !Number.isFinite(Number(raw.price))) continue;
    const sym = raw.symbol;
    const prev = quotes.get(sym);
    if (Array.isArray(raw.spark) && raw.spark.length) {
      sparks.set(sym, raw.spark);
      sparkUpdated.add(sym);
    }
    // SSE payloads omit sparklines: merge so we never lose them.
    const merged = raw.spark ? raw : prev ? { ...prev, ...raw } : raw;
    quotes.set(sym, merged);
    if (!prev) {
      if (!first) added.add(sym);
    } else if (Math.abs(prev.price - merged.price) > 1e-9) {
      changed.add(sym);
      moves.set(sym, prev.price);
    }
  }

  if (!quotes.size) {
    if (first) renderBootError(new Error(payload.error || 'No market data is available yet.'));
    return;
  }

  hasSnapshot = true;
  bootFailed = false;
  el.app.classList.remove('is-booting');

  const rankBefore = getRank(state.xp);
  let filled = [];
  try {
    filled = processOpenOrders(state, quotes, now());
  } catch (error) {
    console.warn('Could not process open orders', error);
  }
  const rolled = rollDayIfNeeded(state, quotes, now());
  const startChanged = ensureStartReference();
  let unlocked = [];
  if (state.onboarded && (first || filled.length || rolled || startChanged || changed.size)) {
    unlocked = evaluateAchievements(state, computeMetrics(state, quotes), now());
  }
  if (filled.length || rolled || startChanged || unlocked.length) persist();

  if (first) {
    validateSelection();
    renderFirstLoad();
  } else {
    if (added.size) {
      tapeBuilt = false;
      renderTape();
      renderWatchlist();
      watchBuilt = true;
    }
    renderLive({ changed, moves, sparkUpdated, added });
  }

  updateLiveChip();
  updateMarketPill();

  if (filled.length) toastFilledOrders(filled);
  celebrateProgress(unlocked, rankBefore);
}

async function loadInitial() {
  try {
    const snapshot = await fetchMarket();
    applySnapshot(snapshot, 'snapshot');
  } catch (error) {
    if (!hasSnapshot) renderBootError(error);
  }
  startStream();
}

function startStream() {
  if (stream) return;
  stream = connectStream({
    onData: (payload, source) => applySnapshot(payload, source),
    onStatus: (status) => {
      streamStatus = status;
      updateLiveChip();
    },
  });
}

function refreshMarket(force = false) {
  if (refreshingMarket) return refreshingMarket;
  if (!force && Date.now() - lastMarketFetch < 4500) return Promise.resolve();
  lastMarketFetch = Date.now();
  refreshingMarket = fetchMarket()
    .then((snapshot) => applySnapshot(snapshot, 'snapshot'))
    .catch(() => {})
    .finally(() => {
      refreshingMarket = null;
    });
  return refreshingMarket;
}

function renderBootError(error) {
  bootFailed = true;
  watchBuilt = false;
  el.watchList.setAttribute('aria-busy', 'false');
  el.watchList.innerHTML = '';
  el.watchEmpty.hidden = false;
  el.watchEmpty.innerHTML = `<b>Market feed unreachable.</b><br />${escapeHtml(error?.message || 'Check your connection and try again.')} <button type="button" class="text-btn" data-retry-market>Try again</button>`;
  if (chart) {
    chart.setLoading(false);
    chart.setEmpty('Market data is unavailable right now.');
  }
  el.stockName.textContent = 'Market data unavailable';
  el.stockMeta.textContent = 'We’ll keep trying to reconnect';
  el.bigPrice.textContent = '—';
  el.mainChange.className = 'change-pill flat';
  el.mainChange.textContent = '—';
  el.priceSub.textContent = 'Waiting for the quote feed';
  el.ticketNote.innerHTML = `${ICONS.alert}<span>Waiting for market data. Your order ticket unlocks as soon as quotes arrive.</span>`;
  el.tradeBtn.disabled = true;
  el.tradeBtn.classList.remove('is-loading');
  el.tradeBtnText.textContent = 'Waiting for quotes';
  setLegendPlaceholder(true);
  updateLiveChip();
}

/* -------------------------- clock + status UI ----------------------- */

function onTick() {
  const t = now();
  updateMarketPill();
  if (market && market.countdownAt && t >= market.countdownAt) {
    // A session boundary just passed: pull a fresh state and quotes.
    if (Date.now() - lastMarketFetch > 8000) refreshMarket(true);
  }
  if (!hasSnapshot && !bootFailed && streamStatus === 'reconnecting') updateLiveChip();
}

function updateMarketPill() {
  if (!market) {
    el.marketPill.dataset.status = 'closed';
    el.marketLabel.textContent = 'Connecting…';
    el.marketSub.textContent = '—';
    return;
  }
  const m = market;
  const t = now();
  el.marketPill.dataset.status = m.status;
  el.marketLabel.textContent = m.label;
  let sub = '';
  const remain = m.countdownAt ? m.countdownAt - t : 0;
  if (m.status === 'open') {
    sub = remain > 0 ? `Closes in ${fmtCountdown(remain)}` : 'Closing…';
  } else if (m.status === 'pre' || m.status === 'after') {
    if (remain <= 0) sub = 'Transitioning…';
    else sub = m.countdownKind === 'close' ? `Ends in ${fmtCountdown(remain)}` : `Opens in ${fmtCountdown(remain)}`;
  } else if (m.nextOpen) {
    const toOpen = m.nextOpen - t;
    if (toOpen <= 0) sub = 'Opening…';
    else if (toOpen < 20 * 3600 * 1000) sub = `Opens in ${fmtCountdown(toOpen)}`;
    else sub = `Opens ${fmtWeekdayEt(m.nextOpen)}`;
  } else {
    sub = 'Closed';
  }
  el.marketSub.textContent = sub;

  const bits = [m.label];
  if (m.reason) bits.push(m.reason);
  if (m.status === 'open' && m.nextClose) bits.push(`Closes ${fmtTimeEt(m.nextClose)} ET${m.earlyClose ? ' (early close)' : ''}`);
  else if (m.nextOpen) bits.push(`Next open ${fmtWeekdayEt(m.nextOpen)} · ${fmtTimeEt(m.nextOpen)} ET`);
  el.marketPill.title = bits.join(' · ');
}

function updateLiveChip() {
  let chipState = 'connecting';
  let text = 'Connecting';
  if (hasSnapshot) {
    if (feedMeta.stale || (streamStatus === 'reconnecting' && market?.status === 'open')) {
      chipState = 'reconnecting';
      text = feedMeta.stale ? 'Stale data' : 'Reconnecting';
    } else if (market?.status === 'open') {
      chipState = 'live';
      text = 'Live';
    } else {
      chipState = 'closed';
      text = market?.status === 'pre' ? 'Pre-market' : market?.status === 'after' ? 'After hours' : 'Last close';
    }
  } else if (bootFailed || streamStatus === 'reconnecting') {
    chipState = 'reconnecting';
    text = 'Offline';
  }
  el.liveChip.dataset.state = chipState;
  el.liveText.textContent = text;
  el.liveChip.title = hasSnapshot
    ? feedMeta.fetchedAt
      ? `Quotes fetched ${fmtTradeWhen(feedMeta.fetchedAt, now())}`
      : 'Quote feed connected'
    : 'Connecting to the quote feed';
}

/* ----------------------- fills & progress toasts -------------------- */

function pnlSpan(value) {
  return `<span class="txt-${dirOf(value)}">${fmtSignedUSD(value)}</span>`;
}

function toastFilledOrders(filled) {
  for (const f of filled) {
    const { order, txn, fillPrice } = f;
    const isBuy = txn.type === 'buy';
    let body = `Filled at <b>${fmtUSD(fillPrice)}</b> · total <b>${fmtUSD(txn.total)}</b>`;
    if (!isBuy) body += ` · P&L ${pnlSpan(txn.realizedPnl)}`;
    toast({
      kind: isBuy ? 'buy' : 'sell',
      icon: isBuy ? 'downLeft' : 'upRight',
      tag: 'Limit filled',
      title: `${isBuy ? 'Bought' : 'Sold'} ${fmtNum(txn.qty, 0)} ${order.symbol}`,
      body,
      ttl: 6500,
    });
  }
}

function celebrateProgress(unlocked, rankBefore) {
  if (unlocked && unlocked.length) {
    for (const a of unlocked) {
      toast({
        kind: 'achievement',
        icon: 'award',
        tag: 'Goal complete',
        title: a.title,
        body: `${escapeHtml(a.desc)} <b>+${a.xp} XP</b>`,
        ttl: 6200,
      });
    }
  }
  const after = getRank(state.xp);
  if (rankBefore && after.index > rankBefore.index) {
    toast({
      kind: 'rank',
      icon: 'crown',
      tag: 'Rank up',
      title: `You’re now ${after.current.name}`,
      body: `New rank unlocked at <b>${after.current.min.toLocaleString('en-US')} XP</b>. Keep climbing.`,
      ttl: 7000,
    });
  }
}

/* ----------------------------- chart layer -------------------------- */

function initChart() {
  chart = new PriceChart(el.chartStage, {
    onRetry: () => loadChart({ animate: false, force: true }),
  });
  chart.setLoading(true);
}

/** Build today's intraday series from the feed sparkline plus the live print. */
function live1D(symbol) {
  const q = quotes.get(symbol);
  if (!q) return null;
  const raw = sparks.get(symbol) || [];
  const pts = raw.map(([t, c]) => [t * 1000, c]);
  const priceT = Number.isFinite(q.marketTime) ? q.marketTime : now();
  if (pts.length) {
    const lastT = pts[pts.length - 1][0];
    const bucket = Math.floor(priceT / 300000) * 300000;
    if (bucket > lastT) pts.push([bucket, q.price]);
    else pts[pts.length - 1] = [lastT, q.price];
  } else {
    pts.push([priceT, q.price]);
  }
  return { symbol, range: '1D', points: pts, baseline: q.prevClose };
}

/** Overlay the latest live price onto the most recent history point. */
function overlayLive(raw) {
  if (!raw) return null;
  const q = quotes.get(raw.symbol);
  const pts = (raw.points || []).map((p) => [p[0], p[1]]);
  if (q && pts.length) {
    const last = pts[pts.length - 1];
    if (Math.abs(last[1] - q.price) > 1e-9) pts[pts.length - 1] = [last[0], q.price];
  }
  return { ...raw, points: pts };
}

function current1D(symbol) {
  const local = live1D(symbol);
  if (local && local.points.length >= 2) return local;
  const cached = chartCache.get(`${symbol}:1D`);
  return cached ? overlayLive(cached) : local;
}

function chartSignature(data) {
  if (!data || !data.points || !data.points.length) return '';
  const n = data.points.length;
  const last = data.points[n - 1];
  return `${data.symbol}:${data.range}:${n}:${last[0]}:${last[1]}:${data.baseline}`;
}

function renderLegend(data) {
  const pts = data?.points || [];
  if (pts.length < 2) {
    setLegendPlaceholder(true);
    return;
  }
  const last = pts[pts.length - 1][1];
  const base = Number.isFinite(Number(data.baseline)) ? Number(data.baseline) : pts[0][1];
  const ret = base > 0 ? ((last - base) / base) * 100 : 0;
  const dir = dirOf(ret);
  el.chartLegend.classList.toggle('is-up', dir === 'up');
  el.chartLegend.classList.toggle('is-down', dir === 'down');
  el.chartReturn.textContent = fmtSignedPct(ret);
  el.chartBaselineLabel.textContent = RANGE_META[data.range]?.baseline || '';
  const meta = RANGE_META[data.range] || {};
  el.chartFootLeft.textContent = `${data.symbol || selected} · ${meta.foot || ''}`;
  const t = pts[pts.length - 1][0];
  el.chartFootRight.textContent = `Last ${fmtUSD(last)} · ${data.range === '1D' ? `${fmtTimeEt(t)} ET` : fmtWeekdayEt(t)}`;
}

function setLegendPlaceholder(unavailable = false) {
  el.chartLegend.classList.remove('is-up', 'is-down');
  el.chartReturn.textContent = unavailable ? '—' : '…';
  el.chartBaselineLabel.textContent = unavailable ? 'history unavailable' : 'loading chart';
  if (unavailable) {
    el.chartFootLeft.textContent = `${selected} · history unavailable`;
    el.chartFootRight.textContent = '—';
  } else {
    el.chartFootLeft.textContent = `${selected} · loading history…`;
    el.chartFootRight.textContent = '';
  }
}

async function loadChart({ animate = true, force = false } = {}) {
  if (!chart) return;
  const symbol = selected;
  const range = chartRange;
  const key = `${symbol}:${range}`;
  const req = ++chartReqId;
  chart.setLive(range === '1D' && market?.status === 'open');

  if (range === '1D') {
    const local = live1D(symbol);
    if (local && local.points.length >= 2) {
      chartSig = chartSignature(local);
      chart.setLoading(false);
      chart.setData(local, { animate });
      renderLegend(local);
      return;
    }
  }

  const cached = chartCache.get(key);
  if (cached && !force) {
    const data = range === '1D' ? current1D(symbol) || overlayLive(cached) : overlayLive(cached);
    chartSig = chartSignature(data);
    chart.setLoading(false);
    chart.setData(data, { animate });
    renderLegend(data);
    return;
  }

  chartSig = '';
  chart.setLoading(true);
  setLegendPlaceholder();

  try {
    const raw = await fetchChart(symbol, range);
    if (req !== chartReqId) return;
    chartCache.set(key, raw);
    const data = range === '1D' ? current1D(symbol) || overlayLive(raw) : overlayLive(raw);
    chartSig = chartSignature(data);
    chart.setData(data, { animate });
    renderLegend(data);
  } catch (error) {
    if (req !== chartReqId) return;
    if (range === '1D') {
      const q = quotes.get(symbol);
      const fallback = q
        ? {
            symbol,
            range: '1D',
            baseline: q.prevClose,
            points: [
              [now() - 3600000, q.prevClose],
              [now(), q.price],
            ],
          }
        : null;
      if (fallback) {
        chartSig = chartSignature(fallback);
        chart.setData(fallback, { animate: false });
        renderLegend(fallback);
      } else {
        chart.setEmpty('Chart history is unavailable right now.');
        setLegendPlaceholder(true);
      }
    } else {
      chart.setEmpty('Chart history is unavailable right now.');
      setLegendPlaceholder(true);
    }
  } finally {
    if (req === chartReqId) chart.setLoading(false);
  }
}

function updateChartLive({ changed, sparkUpdated }) {
  if (!chart) return;
  chart.setLive(chartRange === '1D' && market?.status === 'open');
  if (chartRange === '1D') {
    const relevant = changed.has(selected) || sparkUpdated.has(selected) || market?.status === 'open';
    if (!relevant) return;
    const data = current1D(selected);
    if (!data || data.points.length < 2) return;
    const sig = chartSignature(data);
    if (sig === chartSig) return;
    chartSig = sig;
    chart.updateData(data);
    renderLegend(data);
    return;
  }
  if (!changed.has(selected)) return;
  const cached = chartCache.get(`${selected}:${chartRange}`);
  if (!cached) return;
  const data = overlayLive(cached);
  const sig = chartSignature(data);
  if (sig === chartSig) return;
  chartSig = sig;
  chart.updateData(data);
  renderLegend(data);
}

function setRangeTabs(range) {
  const tabs = $$('.range-tab', el.rangeTabs);
  const idx = Math.max(0, tabs.findIndex((t) => t.dataset.range === range));
  el.rangeTabs.dataset.index = String(idx);
  tabs.forEach((tab, i) => {
    const on = i === idx;
    tab.classList.toggle('is-active', on);
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
    tab.tabIndex = on ? 0 : -1;
  });
}

function setRange(range) {
  if (!RANGE_META[range] || chartRange === range) return;
  chartRange = range;
  setRangeTabs(range);
  loadChart({ animate: !reduceMotion() });
}

/* ----------------------------- ticker tape -------------------------- */

function tapeItemHtml(symbol, q, isIndex, duplicate) {
  const price = isIndex ? fmtNum(q.price, 2) : fmtUSD(q.price);
  const change = fmtSignedPct(q.changePct);
  const dir = dirOf(q.changePct);
  const label = isIndex ? q.short || q.name || symbol : symbol;
  const inner = `<span class="tape-sym">${escapeHtml(label)}</span><span class="tape-price">${price}</span><span class="tape-chg txt-${dir}">${change}</span>`;
  const attrs = `class="tape-item${isIndex ? ' is-index' : ''}" data-symbol="${escapeHtml(symbol)}"`;
  if (isIndex || duplicate) return `<span ${attrs}>${inner}</span>`;
  return `<button type="button" ${attrs} aria-label="${escapeHtml(symbol)} ${fmtUSD(q.price)}, ${change}">${inner}</button>`;
}

function tapeGroupHtml(duplicate) {
  const items = [];
  for (const meta of indexMeta) {
    const q = quotes.get(meta.symbol);
    if (q) items.push(tapeItemHtml(meta.symbol, q, true, duplicate));
  }
  for (const meta of stockMeta) {
    const q = quotes.get(meta.symbol);
    if (q) items.push(tapeItemHtml(meta.symbol, q, false, duplicate));
  }
  return `<div class="tape-group"${duplicate ? ' aria-hidden="true"' : ''}>${items.join('')}</div>`;
}

function renderTape() {
  if (!stockMeta.length) return;
  const anyQuote = [...indexMeta, ...stockMeta].some((m) => quotes.has(m.symbol));
  if (!anyQuote) return;
  el.tapeTrack.innerHTML = `${tapeGroupHtml(false)}${tapeGroupHtml(true)}`;
  tapeBuilt = true;
}

function updateTape(changed, moves) {
  if (!changed.size) return;
  for (const sym of changed) {
    const q = quotes.get(sym);
    if (!q) continue;
    const isIndex = sym.startsWith('^');
    const prev = moves.get(sym);
    for (const item of el.tapeTrack.querySelectorAll(`[data-symbol="${sym}"]`)) {
      const priceEl = item.querySelector('.tape-price');
      const changeEl = item.querySelector('.tape-chg');
      if (!priceEl || !changeEl) continue;
      priceEl.textContent = isIndex ? fmtNum(q.price, 2) : fmtUSD(q.price);
      changeEl.textContent = fmtSignedPct(q.changePct);
      changeEl.className = `tape-chg txt-${dirOf(q.changePct)}`;
      if (prev != null && Math.abs(prev - q.price) > 1e-9) {
        flashClass(priceEl, q.price > prev ? 'flash-up' : 'flash-down');
      }
    }
  }
}

/* ------------------------------ watchlist --------------------------- */

function renderWatchSkeleton() {
  watchBuilt = false;
  el.watchList.setAttribute('aria-busy', 'true');
  el.watchEmpty.hidden = true;
  el.watchList.innerHTML = Array.from(
    { length: 9 },
    () => '<div class="watch-skeleton" aria-hidden="true"><i></i><i></i><i></i></div>',
  ).join('');
}

function watchRowHtml(symbol) {
  const q = quotes.get(symbol);
  const meta = stockMeta.find((s) => s.symbol === symbol) || q || { symbol, name: symbol };
  const held = (state.holdings[symbol]?.qty || 0) > 0;
  const active = symbol === selected;
  const idHtml = `<span class="watch-id"><span class="watch-symbol">${escapeHtml(symbol)}<i class="held-dot" title="You own this stock"${held ? '' : ' hidden'}></i></span><span class="watch-name">${escapeHtml(meta.name || '')}</span></span>`;
  if (!q) {
    return `<button type="button" class="watch-row${active ? ' is-active' : ''}" role="option" aria-selected="${active}" data-symbol="${escapeHtml(symbol)}">${idHtml}<span class="watch-spark"></span><span class="watch-quote"><span class="watch-price">—</span><span class="watch-change txt-flat">—</span></span></button>`;
  }
  const dir = dirOf(q.changePct);
  const spark = Array.isArray(q.spark) ? sparkSvg(q.spark, q.prevClose) : '';
  const label = `${symbol} ${meta.name || ''}, ${fmtUSD(q.price)}, ${fmtSignedPct(q.changePct)}${held ? ', owned' : ''}`;
  return `<button type="button" class="watch-row${active ? ' is-active' : ''}" role="option" aria-selected="${active}" data-symbol="${escapeHtml(symbol)}" aria-label="${escapeHtml(label)}">${idHtml}<span class="watch-spark">${spark}</span><span class="watch-quote"><span class="watch-price">${fmtUSD(q.price)}</span><span class="watch-change txt-${dir}">${fmtSignedPct(q.changePct)}</span></span></button>`;
}

function renderWatchlist() {
  if (!stockMeta.length) {
    renderWatchSkeleton();
    return;
  }
  watchBuilt = true;
  el.watchList.setAttribute('aria-busy', 'false');
  el.watchList.innerHTML = stockMeta.map((s) => watchRowHtml(s.symbol)).join('');
  applyWatchFilter();
  stagger(el.watchList, '.watch-row', 16);
}

function applyWatchFilter() {
  if (!watchBuilt) return;
  const query = watchFilter;
  let visible = 0;
  for (const row of $$('.watch-row', el.watchList)) {
    const sym = row.dataset.symbol;
    const meta = stockMeta.find((s) => s.symbol === sym) || {};
    const haystack = `${sym} ${meta.name || ''} ${meta.sector || ''}`.toLowerCase();
    const show = !query || haystack.includes(query);
    row.hidden = !show;
    if (show) visible += 1;
  }
  const empty = visible === 0;
  el.watchEmpty.hidden = !empty;
  if (empty) {
    const typed = el.watchSearch.value.trim();
    el.watchEmpty.textContent = `No stocks match “${typed}”. Try a symbol like NVDA or a sector like Energy.`;
  }
}

function updateWatchRows(changed, moves) {
  if (!watchBuilt || !changed.size) return;
  for (const sym of changed) {
    const q = quotes.get(sym);
    const row = el.watchList.querySelector(`.watch-row[data-symbol="${sym}"]`);
    if (!q || !row) continue;
    const priceEl = row.querySelector('.watch-price');
    const changeEl = row.querySelector('.watch-change');
    if (!priceEl || !changeEl) continue;
    priceEl.textContent = fmtUSD(q.price);
    changeEl.textContent = fmtSignedPct(q.changePct);
    changeEl.className = `watch-change txt-${dirOf(q.changePct)}`;
    const prev = moves.get(sym);
    if (prev != null && Math.abs(prev - q.price) > 1e-9) {
      flashClass(priceEl, q.price > prev ? 'flash-up' : 'flash-down');
    }
  }
}

function updateWatchSparks(sparkUpdated) {
  if (!watchBuilt || !sparkUpdated || !sparkUpdated.size) return;
  for (const sym of sparkUpdated) {
    const q = quotes.get(sym);
    const host = el.watchList.querySelector(`.watch-row[data-symbol="${sym}"] .watch-spark`);
    if (q && host && Array.isArray(q.spark)) host.innerHTML = sparkSvg(q.spark, q.prevClose);
  }
}

function updateHeldDots() {
  for (const row of $$('.watch-row', el.watchList)) {
    const dot = row.querySelector('.held-dot');
    if (dot) dot.hidden = !((state.holdings[row.dataset.symbol]?.qty || 0) > 0);
  }
}

/* --------------------------- stock header/stats --------------------- */

function renderStockHead({ immediate = false, flash = false, prevPrice = null } = {}) {
  const q = quotes.get(selected);
  el.stockSymbol.textContent = selected;
  el.ticketSymbol.textContent = selected;
  if (!q) {
    el.stockName.textContent = 'Waiting for market data…';
    el.stockMeta.textContent = 'Connecting to live quotes';
    setNumber(el.bigPrice, 0, () => '—');
    el.mainChange.className = 'change-pill flat';
    el.mainChange.textContent = '—';
    el.mainChange.removeAttribute('title');
    el.priceSub.textContent = '—';
    return;
  }
  el.stockName.textContent = q.name || selected;
  el.stockMeta.textContent = `${q.exchange || 'US'} · ${q.sector || 'Equity'}`;
  if (immediate) setNumber(el.bigPrice, q.price, fmtUSD);
  else animateNumber(el.bigPrice, q.price, fmtUSD, { duration: 560 });
  if (flash && prevPrice != null && Math.abs(prevPrice - q.price) > 1e-9) {
    flashClass(el.bigPrice, q.price > prevPrice ? 'flash-up' : 'flash-down', 900);
  }
  const dir = dirOf(q.changePct);
  el.mainChange.className = `change-pill ${dir}`;
  el.mainChange.textContent = fmtSignedPct(q.changePct);
  el.mainChange.title = `${fmtSignedUSD(q.change)} today vs previous close`;
  el.priceSub.textContent = `Today ${fmtSignedUSD(q.change)} (${fmtSignedPct(q.changePct)}) · ${fmtTimeEt(q.marketTime)} ET`;
}

function rangePosition(value, low, high) {
  if (!(high > low)) return 50;
  return clamp(((value - low) / (high - low)) * 100, 0, 100);
}

function renderStats() {
  el.statsRow.innerHTML = `
    <div class="stat-cell">
      <span class="stat-label">Day range</span>
      <div class="stat-values"><span data-field="dayLow">—</span><span data-field="dayHigh">—</span></div>
      <div class="range-track"><span class="range-marker" data-field="dayMarker" style="left:50%"></span></div>
    </div>
    <div class="stat-cell">
      <span class="stat-label">52-week range</span>
      <div class="stat-values"><span data-field="wLow">—</span><span data-field="wHigh">—</span></div>
      <div class="range-track"><span class="range-marker" data-field="wMarker" style="left:50%"></span></div>
    </div>
    <div class="stat-cell">
      <span class="stat-label">Volume</span>
      <p class="stat-big" data-field="volume">—</p>
      <p class="stat-sub" data-field="volumeSub">shares today</p>
    </div>
    <div class="stat-cell">
      <span class="stat-label">Prev close</span>
      <p class="stat-big" data-field="prevClose">—</p>
      <p class="stat-sub" data-field="prevSub">previous session</p>
    </div>`;
  updateStats();
}

function updateStats() {
  const q = quotes.get(selected);
  if (!q) return;
  const field = (name) => el.statsRow.querySelector(`[data-field="${name}"]`);
  const dayLow = Math.min(Number.isFinite(q.dayLow) ? q.dayLow : q.price, q.price);
  const dayHigh = Math.max(Number.isFinite(q.dayHigh) ? q.dayHigh : q.price, q.price);
  const dayLowEl = field('dayLow');
  const dayHighEl = field('dayHigh');
  const dayMarker = field('dayMarker');
  if (dayLowEl) dayLowEl.textContent = fmtUSD(dayLow);
  if (dayHighEl) dayHighEl.textContent = fmtUSD(dayHigh);
  if (dayMarker) dayMarker.style.left = `${rangePosition(q.price, dayLow, dayHigh)}%`;

  const wLow = Number(q.week52Low);
  const wHigh = Number(q.week52High);
  const has52 = Number.isFinite(wLow) && Number.isFinite(wHigh) && wLow > 0 && wHigh > 0;
  const wLowEl = field('wLow');
  const wHighEl = field('wHigh');
  const wMarker = field('wMarker');
  if (wLowEl) wLowEl.textContent = has52 ? fmtUSD(wLow) : '—';
  if (wHighEl) wHighEl.textContent = has52 ? fmtUSD(wHigh) : '—';
  if (wMarker) wMarker.style.left = `${has52 ? rangePosition(q.price, wLow, wHigh) : 50}%`;

  const volume = field('volume');
  const volumeSub = field('volumeSub');
  const prevClose = field('prevClose');
  const prevSub = field('prevSub');
  if (volume) volume.textContent = fmtVolume(q.volume);
  if (volumeSub) volumeSub.textContent = q.volume == null ? 'volume unavailable' : 'shares today';
  if (prevClose) prevClose.textContent = fmtUSD(q.prevClose);
  if (prevSub) prevSub.textContent = `${q.exchange || 'US'} · ${q.currency || 'USD'}`;
}

/* ------------------------------ order ticket ------------------------ */

function setSeg(toggleEl, value) {
  toggleEl.dataset.value = value;
  for (const btn of $$('.seg-btn', toggleEl)) {
    const on = btn.dataset.value === value;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

function setBtnIcon(kind) {
  if (btnIcon === kind) return;
  btnIcon = kind;
  el.tradeBtnIcon.innerHTML = kind === 'check' ? ICONS.check : ICONS.arrow;
}

function renderTicket() {
  const q = quotes.get(selected);
  const qty = parseQty(tx.qty);
  const limit = parseLimit(tx.limit);
  el.ticketSymbol.textContent = selected;

  setSeg(el.sideToggle, tx.side);
  setSeg(el.typeToggle, tx.type);
  const isLimit = tx.type === 'limit';
  el.limitWrap.classList.toggle('is-open', isLimit);
  el.limitWrap.setAttribute('aria-hidden', isLimit ? 'false' : 'true');
  el.limitInput.tabIndex = isLimit ? 0 : -1;

  const locked = !q || trading || Boolean(tradeSuccess);
  for (const btn of $$('button', el.quickRow)) btn.disabled = locked;
  el.qtyMinus.disabled = locked;
  el.qtyPlus.disabled = locked;
  el.qtyInput.disabled = locked;
  el.limitInput.disabled = locked;
  for (const btn of $$('.seg-btn', el.sideToggle)) btn.disabled = locked;
  for (const btn of $$('.seg-btn', el.typeToggle)) btn.disabled = locked;
  const lastQuick = el.quickRow.lastElementChild;
  if (lastQuick) lastQuick.textContent = tx.side === 'sell' ? 'All' : 'Max';

  if (!q) {
    el.qtyHint.textContent = tx.side === 'buy' ? 'Buying power —' : 'Shares available —';
    el.estPriceLabel.textContent = 'Est. price';
    el.estPrice.textContent = '—';
    el.estTotalLabel.textContent = 'Est. total';
    el.estTotal.textContent = '—';
    el.limitHint.textContent = 'Waiting for a live quote…';
    el.tradeBtn.className = `trade-btn ${tx.side}`;
    el.tradeBtn.disabled = true;
    el.tradeBtnText.textContent = 'Waiting for quotes';
    setBtnIcon('arrow');
    el.ticketNote.className = 'ticket-note';
    el.ticketNote.innerHTML = `${ICONS.info}<span>Quotes are on their way. The ticket unlocks as soon as the feed connects.</span>`;
    return;
  }

  const sideLabel = tx.side === 'buy' ? 'Buy' : 'Sell';
  const bp = buyingPower(state);
  const held = state.holdings[selected]?.qty || 0;
  const avail = availableShares(state, selected);
  el.qtyHint.textContent =
    tx.side === 'buy'
      ? `Buying power ${fmtUSD(bp)}`
      : held > 0
        ? `${fmtNum(avail, 0)} of ${fmtNum(held, 0)} share${held === 1 ? '' : 's'} available`
        : `No ${selected} shares to sell`;

  const v = validateOrder(state, q, { side: tx.side, type: tx.type, qty, limitPrice: limit });
  const hasLimit = Number.isFinite(limit) && limit > 0;
  const marketable = hasLimit && (tx.side === 'buy' ? limit >= q.price - 1e-9 : limit <= q.price + 1e-9);

  let priceLabel = 'Est. price';
  let totalLabel = 'Est. total';
  let estPrice = q.price;
  let estTotal = qty > 0 ? qty * q.price : NaN;
  if (isLimit) {
    if (v.ok && v.fillNow) {
      priceLabel = 'Est. fill price';
      estPrice = v.fillPrice;
      estTotal = qty * v.fillPrice;
    } else if (hasLimit) {
      priceLabel = 'Limit price';
      totalLabel = tx.side === 'buy' ? 'Cash reserved' : 'Est. total';
      estPrice = limit;
      estTotal = qty > 0 ? qty * limit : NaN;
    } else {
      priceLabel = 'Limit price';
      totalLabel = tx.side === 'buy' ? 'Cash reserved' : 'Est. total';
      estPrice = NaN;
      estTotal = NaN;
    }
  }
  el.estPriceLabel.textContent = priceLabel;
  el.estPrice.textContent = Number.isFinite(estPrice) && estPrice > 0 ? fmtUSD(estPrice) : '—';
  el.estTotalLabel.textContent = totalLabel;
  el.estTotal.textContent = Number.isFinite(estTotal) && estTotal > 0 ? fmtUSD(estTotal) : '—';

  if (isLimit) {
    if (!hasLimit) {
      el.limitHint.textContent =
        tx.side === 'buy' ? 'Set the most you’ll pay per share.' : 'Set the least you’ll accept per share.';
    } else if (marketable) {
      el.limitHint.textContent = `Marketable now — fills at the current price of ${fmtUSD(q.price)}.`;
    } else {
      const diff = ((limit - q.price) / q.price) * 100;
      const rel = `${Math.abs(diff).toFixed(2)}% ${diff > 0 ? 'above' : 'below'} the market`;
      el.limitHint.textContent =
        tx.side === 'buy'
          ? `Buy limit · ${rel}. Fills at ${fmtUSD(limit)} or lower.`
          : `Sell limit · ${rel}. Fills at ${fmtUSD(limit)} or higher.`;
    }
  }

  el.tradeBtn.className = `trade-btn ${tx.side}`;
  if (tradeSuccess) {
    el.tradeBtn.classList.add('is-success');
    el.tradeBtn.disabled = true;
    el.tradeBtnText.textContent = tradeSuccess.text;
    setBtnIcon('check');
  } else if (trading) {
    el.tradeBtn.classList.add('is-loading');
    el.tradeBtn.disabled = true;
    el.tradeBtnText.textContent = 'Placing order…';
    setBtnIcon('arrow');
  } else {
    el.tradeBtn.disabled = !v.ok;
    if (qty > 0) el.tradeBtnText.textContent = `${sideLabel} ${fmtNum(qty, 0)} share${qty === 1 ? '' : 's'}`;
    else el.tradeBtnText.textContent = `${sideLabel} shares`;
    if (isLimit && !(v.ok && v.fillNow)) el.tradeBtnText.textContent = `Place ${tx.side} limit`;
    setBtnIcon('arrow');
  }

  let note = '';
  let isError = false;
  if (!v.ok) {
    note = escapeHtml(v.error || 'This order can’t be placed.');
    isError = true;
  } else if (isLimit && !v.fillNow) {
    note =
      tx.side === 'buy'
        ? `Queued until ${escapeHtml(selected)} trades at or below <b>${fmtUSD(limit)}</b>. <b>${fmtUSD(qty * limit)}</b> stays reserved until it fills or you cancel.`
        : `Queued until ${escapeHtml(selected)} trades at or above <b>${fmtUSD(limit)}</b>. <b>${fmtNum(qty, 0)}</b> share${qty === 1 ? '' : 's'} stay reserved until it fills or you cancel.`;
  } else if (isLimit) {
    note = `This limit is marketable, so it fills now at <b>${fmtUSD(v.fillPrice)}</b>. Commission-free.`;
  } else if (market?.status === 'open') {
    note = 'Fills at the live market price. Commission-free, whole shares only.';
  } else {
    const phase = market?.status === 'pre' ? 'Pre-market' : market?.status === 'after' ? 'After hours' : 'Market closed';
    note = `<b>${phase}.</b> Orders fill now at the last regular price, <b>${fmtUSD(q.price)}</b> (${fmtTimeEt(q.marketTime)} ET).`;
  }
  el.ticketNote.className = `ticket-note${isError ? ' is-error' : ''}`;
  el.ticketNote.innerHTML = `${isError ? ICONS.alert : ICONS.info}<span>${note}</span>`;
}

/* --------------------- side cards: position + orders ---------------- */

function renderPositionCard() {
  const h = state.holdings[selected];
  const q = quotes.get(selected);
  if (!h) {
    el.positionCard.hidden = true;
    el.positionCard.innerHTML = '';
    return;
  }
  const price = q ? q.price : h.avgCost;
  const value = h.qty * price;
  const cost = h.qty * h.avgCost;
  const pnl = value - cost;
  const pct = cost > 0 ? (pnl / cost) * 100 : 0;
  const dir = dirOf(pnl);
  el.positionCard.hidden = false;
  el.positionCard.innerHTML = `
    <div class="mini-head"><h3 class="mini-title">Your position</h3><span class="mini-symbol">${escapeHtml(selected)}</span></div>
    <div class="position-grid">
      <div class="pos-stat"><span>Shares</span><b>${fmtNum(h.qty, 0)}</b></div>
      <div class="pos-stat"><span>Avg cost</span><b>${fmtUSD(h.avgCost)}</b></div>
      <div class="pos-stat"><span>Total P&amp;L</span><b class="${dir === 'up' ? 'up' : dir === 'down' ? 'down' : ''}">${fmtSignedUSD(pnl)}</b></div>
    </div>
    <div class="position-foot"><span>Market value <b>${fmtUSD(value)}</b></span><span>${fmtSignedPct(pct)} total</span></div>`;
}

function orderRowHtml(order) {
  const sideWord = order.side === 'buy' ? 'Buy' : 'Sell';
  const qty = fmtNum(order.qty, 0);
  const limit = fmtUSD(order.limitPrice);
  const sym = escapeHtml(order.symbol);
  const sub =
    order.side === 'buy'
      ? `Limit ${limit} · ${fmtUSD(order.qty * order.limitPrice)} reserved`
      : `Limit ${limit} · ${qty} share${order.qty === 1 ? '' : 's'} reserved`;
  return `<div class="order-row" data-order-id="${escapeHtml(order.id)}">
      <span class="order-side ${order.side}" aria-hidden="true">${order.side === 'buy' ? 'B' : 'S'}</span>
      <div class="order-main"><b>${sideWord} ${qty} ${sym}</b><span>${sub}</span></div>
      <button type="button" class="order-cancel" data-cancel-order="${escapeHtml(order.id)}" aria-label="Cancel order: ${sideWord} ${qty} ${sym} at ${limit}" title="Cancel order">${ICONS.x16}</button>
    </div>`;
}

function renderTradeOrders() {
  const list = state.orders.filter((o) => o.symbol === selected).reverse();
  if (!list.length) {
    el.tradeOrdersCard.hidden = true;
    el.tradeOrdersCard.innerHTML = '';
    return;
  }
  el.tradeOrdersCard.hidden = false;
  el.tradeOrdersCard.innerHTML = `<div class="mini-head"><h3 class="mini-title">Open orders</h3><span class="mini-symbol">${list.length} working</span></div>${list.map(orderRowHtml).join('')}`;
}

function renderSideCards() {
  renderPositionCard();
  renderTradeOrders();
}

/* ------------------------- chrome + orchestration ------------------- */

function renderChrome(immediate = false) {
  const m = computeMetrics(state, quotes);
  animateNumber(el.topEquity, m.equity, fmtUSD, { immediate, duration: 560 });
  const dir = dirOf(m.dayChange);
  el.topDayChange.textContent = `${fmtSignedUSD(m.dayChange)} today`;
  el.topDayChange.className = `top-equity-change txt-${dir}`;
  el.navBadge.hidden = state.orders.length === 0;
  el.navBadge.textContent = String(state.orders.length);
}

function renderFirstLoad() {
  if (!tapeBuilt) renderTape();
  renderWatchlist();
  updateHeldDots();
  renderChrome(true);
  renderStockHead({ immediate: true });
  renderStats();
  loadChart({ animate: !reduceMotion() });
  renderTicket();
  renderSideCards();
  if (currentView === 'portfolio') renderPortfolio({ first: !pfMounted, force: true });
  moveNavThumb();
}

function renderLive({ changed, moves, sparkUpdated }) {
  updateTape(changed, moves);
  updateWatchRows(changed, moves);
  updateWatchSparks(sparkUpdated);
  if (changed.has(selected)) {
    renderStockHead({ flash: true, prevPrice: moves.get(selected) });
    updateStats();
  }
  updateChartLive({ changed, sparkUpdated });
  renderTicket();
  renderSideCards();
  renderChrome(false);
  if (currentView === 'portfolio') renderPortfolio({ live: true, force: false });
}

function renderAfterStateChange() {
  updateHeldDots();
  renderChrome(false);
  renderTicket();
  renderSideCards();
  renderPortfolio({ force: true });
}

function renderIdle() {
  setRangeTabs('1D');
  renderStockHead({ immediate: true });
  renderStats();
  renderTicket();
  renderChrome(true);
}

/* --------------------------- user actions --------------------------- */

function selectSymbol(symbol) {
  if (!symbol || symbol === selected || symbol.startsWith('^')) return;
  if (!stockMeta.some((s) => s.symbol === symbol) && !quotes.has(symbol)) return;
  selected = symbol;
  state.selected = symbol;
  persist();

  tx.limit = '';
  el.limitInput.value = '';
  tx.qty = '1';
  el.qtyInput.value = '1';
  tradeSuccess = null;
  clearTimeout(successTimer);

  for (const row of $$('.watch-row', el.watchList)) {
    const on = row.dataset.symbol === symbol;
    row.classList.toggle('is-active', on);
    row.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  if (tx.type === 'limit') {
    const q = quotes.get(symbol);
    if (q) {
      tx.limit = fmtLimitPrice(q.price);
      el.limitInput.value = tx.limit;
    }
  }
  if (watchBuilt) {
    const activeRow = el.watchList.querySelector('.watch-row.is-active');
    const list = el.watchList;
    if (activeRow && (list.scrollWidth > list.clientWidth + 4 || list.scrollHeight > list.clientHeight + 4)) {
      activeRow.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  renderStockHead({ immediate: true });
  renderStats();
  loadChart({ animate: !reduceMotion() });
  renderTicket();
  renderSideCards();
  const q = quotes.get(symbol);
  announce(`${symbol}${q ? `, ${q.name}, ${fmtUSD(q.price)}, ${fmtSignedPct(q.changePct)}` : ''} selected`);
}

function setSide(side) {
  const next = side === 'sell' ? 'sell' : 'buy';
  if (tx.side === next || trading) return;
  tx.side = next;
  if (tradeSuccess) {
    tradeSuccess = null;
    clearTimeout(successTimer);
  }
  renderTicket();
  announce(next === 'buy' ? 'Buy side selected' : 'Sell side selected');
}

function setType(type) {
  const next = type === 'limit' ? 'limit' : 'market';
  if (tx.type === next || trading) return;
  tx.type = next;
  if (next === 'limit' && !tx.limit) {
    const q = quotes.get(selected);
    if (q) {
      tx.limit = fmtLimitPrice(q.price);
      el.limitInput.value = tx.limit;
    }
  }
  if (tradeSuccess) {
    tradeSuccess = null;
    clearTimeout(successTimer);
  }
  renderTicket();
  announce(next === 'limit' ? 'Limit order selected' : 'Market order selected');
}

function setQty(value) {
  const n = clamp(Math.floor(Number(value) || 0), 0, MAX_QTY);
  tx.qty = n > 0 ? String(n) : '';
  el.qtyInput.value = tx.qty;
  if (tradeSuccess) {
    tradeSuccess = null;
    clearTimeout(successTimer);
  }
  renderTicket();
}

function applyQuickPct(pct) {
  const q = quotes.get(selected);
  if (!q || trading || tradeSuccess) return;
  let maxQty = 0;
  if (tx.side === 'buy') {
    const limit = parseLimit(tx.limit);
    const budget = tx.type === 'limit' && Number.isFinite(limit) && limit > 0 && limit < q.price ? limit : q.price;
    maxQty = budget > 0 ? Math.floor((buyingPower(state) + 1e-6) / budget) : 0;
  } else {
    maxQty = availableShares(state, selected);
  }
  const picked = Math.floor(maxQty * pct);
  setQty(Math.max(1, Math.min(MAX_QTY, picked)));
  announce(`${fmtNum(parseQty(tx.qty), 0)} shares`);
}

function indicateInvalid(message) {
  el.ticket.classList.remove('is-shaking');
  void el.ticket.offsetWidth;
  el.ticket.classList.add('is-shaking');
  setTimeout(() => el.ticket.classList.remove('is-shaking'), 420);
  if (message) announce(message);
}

function flashTradeSuccess(info, ms = 1250) {
  tradeSuccess = info;
  clearTimeout(successTimer);
  renderTicket();
  successTimer = setTimeout(() => {
    tradeSuccess = null;
    renderTicket();
  }, ms);
}

async function submitTrade() {
  if (trading || tradeSuccess) return;
  const q0 = quotes.get(selected);
  if (!q0) return;
  const qty = parseQty(tx.qty);
  const limit = parseLimit(tx.limit);
  const firstCheck = validateOrder(state, q0, { side: tx.side, type: tx.type, qty, limitPrice: limit });
  if (!firstCheck.ok) {
    indicateInvalid(firstCheck.error);
    return;
  }

  trading = true;
  renderTicket();
  announce('Placing order…');
  await wait(reduceMotion() ? 30 : 300);

  const q = quotes.get(selected) || q0;
  const v = validateOrder(state, q, { side: tx.side, type: tx.type, qty, limitPrice: limit });
  if (!v.ok) {
    trading = false;
    renderTicket();
    indicateInvalid(v.error);
    toast({ kind: 'alert', icon: 'alert', title: 'Order not placed', body: escapeHtml(v.error || 'Please try again.'), ttl: 5000 });
    return;
  }

  const side = tx.side;
  const type = tx.type;
  const symbol = selected;
  const ts = now();
  const rankBefore = getRank(state.xp);
  let fill = null;
  let order = null;
  try {
    if (v.fillNow) {
      const txn = applyFill(state, { symbol, side, qty, price: v.fillPrice, orderType: type, ts });
      fill = { txn, fillPrice: v.fillPrice };
    } else {
      order = addLimitOrder(state, { symbol, side, qty, limitPrice: limit, ts });
    }
  } catch (error) {
    trading = false;
    renderTicket();
    toast({
      kind: 'alert',
      icon: 'alert',
      title: 'Order not placed',
      body: escapeHtml(error?.message || 'Something went wrong while placing the order.'),
      ttl: 5000,
    });
    return;
  }

  const unlocked = evaluateAchievements(state, computeMetrics(state, quotes), ts);
  persist();
  trading = false;
  tx.qty = '1';
  el.qtyInput.value = '1';

  const isBuy = side === 'buy';
  const successText = fill
    ? `Filled · ${isBuy ? 'Bought' : 'Sold'} ${fmtNum(fill.txn.qty, 0)} ${symbol}`
    : 'Limit order working';
  tradeSuccess = { text: successText };
  renderAfterStateChange();
  clearTimeout(successTimer);
  successTimer = setTimeout(() => {
    tradeSuccess = null;
    renderTicket();
  }, fill ? 1400 : 1250);

  if (fill) {
    const txn = fill.txn;
    let body = `Filled at <b>${fmtUSD(txn.price)}</b> · total <b>${fmtUSD(txn.total)}</b>`;
    if (!isBuy) body += ` · P&L ${pnlSpan(txn.realizedPnl)}`;
    toast({
      kind: isBuy ? 'buy' : 'sell',
      icon: isBuy ? 'downLeft' : 'upRight',
      title: `${isBuy ? 'Bought' : 'Sold'} ${fmtNum(txn.qty, 0)} ${symbol}`,
      body,
      ttl: 5200,
    });
    announce(`${isBuy ? 'Bought' : 'Sold'} ${txn.qty} shares of ${symbol} at ${fmtUSD(txn.price)}.`);
  } else {
    toast({
      kind: 'limit',
      icon: 'clock',
      tag: 'Queued',
      title: `${isBuy ? 'Buy' : 'Sell'} limit · ${fmtNum(order.qty, 0)} ${symbol}`,
      body: `Works until ${escapeHtml(symbol)} trades at or ${isBuy ? 'below' : 'above'} <b>${fmtUSD(order.limitPrice)}</b>. ${
        isBuy ? `<b>${fmtUSD(order.qty * order.limitPrice)}</b> cash reserved` : `<b>${fmtNum(order.qty, 0)}</b> share${order.qty === 1 ? '' : 's'} reserved`
      } until it fills or you cancel.`,
      ttl: 6500,
    });
    announce(`Limit order placed. ${isBuy ? 'Buy' : 'Sell'} ${order.qty} ${symbol} at ${fmtUSD(order.limitPrice)}.`);
  }

  celebrateProgress(unlocked, rankBefore);
}

function cancelOrderById(id) {
  const order = cancelOrder(state, id);
  if (!order) return;
  persist();
  renderAfterStateChange();
  const sideWord = order.side === 'buy' ? 'Buy' : 'Sell';
  toast({
    kind: 'neutral',
    icon: 'x14',
    title: 'Order canceled',
    body: `${sideWord} ${fmtNum(order.qty, 0)} ${escapeHtml(order.symbol)} at <b>${fmtUSD(order.limitPrice)}</b> is no longer working. Reserved ${order.side === 'buy' ? 'cash' : 'shares'} released.`,
    ttl: 4500,
  });
  announce(`Order canceled. ${sideWord} ${order.qty} ${order.symbol} at ${fmtUSD(order.limitPrice)}.`);
}

/* ---------------------------- portfolio view ------------------------ */

function applyDirClass(node, base, dir) {
  node.className = `${base}${dir === 'up' ? ' up' : dir === 'down' ? ' down' : ''}`;
}

function positionsHtml(m) {
  if (!m.positions.length) {
    return `<div class="empty-state">
        <span class="empty-glyph" aria-hidden="true">${ICONS.candles}</span>
        <h3>Nothing on the books yet</h3>
        <p>Buy your first stock and it will show up here with its live value, day move and total P&amp;L.</p>
        <button type="button" class="btn-dark" data-goto-trade>Make your first trade ${ICONS.arrow}</button>
      </div>`;
  }
  const rows = m.positions
    .map((p) => {
      const pnlDir = dirOf(p.pnl);
      const dayDir = dirOf(p.dayChangePct);
      const pnlTxt = pnlDir === 'flat' ? 'txt-flat' : `txt-${pnlDir}`;
      return `<tr data-symbol="${escapeHtml(p.symbol)}" data-stagger>
          <td class="pos-stock"><button type="button" class="pos-link" data-trade-symbol="${escapeHtml(p.symbol)}" aria-label="Trade ${escapeHtml(p.symbol)}"><span class="pos-sym">${escapeHtml(p.symbol)}</span><span class="pos-name">${escapeHtml(p.name)}</span></button></td>
          <td class="num pos-shares" data-label="Shares">${fmtNum(p.qty, 0)}</td>
          <td class="num pos-avg" data-label="Avg cost">${fmtUSD(p.avgCost)}</td>
          <td class="num pos-price" data-label="Price" data-field="price" data-v="${p.price}">${fmtUSD(p.price)}</td>
          <td class="num pos-day" data-label="Day" data-field="day"><span class="pos-day txt-${dayDir}">${fmtSignedPct(p.dayChangePct)}</span></td>
          <td class="num pos-total pos-val" data-label="Value" data-field="value">${fmtUSD(p.value)}</td>
          <td class="num pos-total pos-pnl-cell" data-label="Total P&amp;L" data-field="pnl"><span class="pos-pnl"><b class="${pnlTxt}">${fmtSignedUSD(p.pnl)}</b><span>${fmtSignedPct(p.pnlPct)}</span></span></td>
          <td class="pos-actions"><button type="button" class="mini-trade-btn" data-sell-symbol="${escapeHtml(p.symbol)}" aria-label="Sell ${escapeHtml(p.symbol)}">Sell</button></td>
        </tr>`;
    })
    .join('');
  return `<div class="positions-scroll"><table class="positions-table">
      <thead><tr><th>Stock</th><th class="num">Shares</th><th class="num">Avg cost</th><th class="num">Price</th><th class="num">Day</th><th class="num">Value</th><th class="num">Total P&amp;L</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

function updatePositionCells(m) {
  for (const p of m.positions) {
    const row = el.positionsWrap.querySelector(`tr[data-symbol="${p.symbol}"]`);
    if (!row) continue;
    const priceEl = row.querySelector('[data-field="price"]');
    const dayEl = row.querySelector('[data-field="day"]');
    const valueEl = row.querySelector('[data-field="value"]');
    const pnlEl = row.querySelector('[data-field="pnl"]');
    if (priceEl) {
      const prev = Number(priceEl.dataset.v);
      if (Number.isFinite(prev) && Math.abs(prev - p.price) > 1e-9) {
        flashClass(priceEl, p.price > prev ? 'flash-up' : 'flash-down');
      }
      priceEl.textContent = fmtUSD(p.price);
      priceEl.dataset.v = String(p.price);
    }
    if (dayEl) dayEl.innerHTML = `<span class="pos-day txt-${dirOf(p.dayChangePct)}">${fmtSignedPct(p.dayChangePct)}</span>`;
    if (valueEl) valueEl.textContent = fmtUSD(p.value);
    if (pnlEl) {
      const dir = dirOf(p.pnl);
      pnlEl.innerHTML = `<span class="pos-pnl"><b class="txt-${dir}">${fmtSignedUSD(p.pnl)}</b><span>${fmtSignedPct(p.pnlPct)}</span></span>`;
    }
  }
}

function activityRowHtml(t) {
  const isBuy = t.type === 'buy';
  const realized = Number(t.realizedPnl) || 0;
  const pnlTxt = dirOf(realized) === 'flat' ? '' : ` txt-${dirOf(realized)}`;
  const qty = fmtNum(t.qty, 0);
  const subText = isBuy
    ? `${qty} @ ${fmtUSD(t.price)}`
    : `P&L ${fmtSignedUSD(realized)}`;
  return `<li class="activity-row" data-stagger>
      <span class="act-icon ${isBuy ? 'buy' : 'sell'}" aria-hidden="true">${isBuy ? ICONS.downLeft : ICONS.upRight}</span>
      <div class="act-main">
        <b>${isBuy ? 'Bought' : 'Sold'} ${qty} ${escapeHtml(t.symbol)}</b>
        <span>${t.orderType === 'limit' ? 'Limit' : 'Market'} · ${escapeHtml(fmtTradeWhen(t.ts, now()))}</span>
      </div>
      <div class="act-amt">
        <b>${isBuy ? '-' : '+'}${fmtUSD(t.total)}</b>
        <span class="${isBuy ? '' : pnlTxt}">${isBuy ? subText : `${subText}`}</span>
      </div>
    </li>`;
}

function renderActivityList(animate = false) {
  const all = state.transactions;
  el.activityToggle.hidden = all.length <= 6;
  el.activityToggle.textContent = activityExpanded ? 'Show less' : `View all (${all.length})`;
  if (!all.length) {
    el.activityList.innerHTML = `<div class="activity-list"><div class="empty-state">
        <span class="empty-glyph" aria-hidden="true">${ICONS.receipt}</span>
        <h3>No trades yet</h3>
        <p>Your fills and queued limit executions will be logged here, with realized P&amp;L on every sale.</p>
      </div></div>`;
    return;
  }
  const list = activityExpanded ? all : all.slice(0, 6);
  el.activityList.innerHTML = `<ul class="activity-list">${list.map(activityRowHtml).join('')}</ul>`;
  if (animate) stagger(el.activityList, '.activity-row', 18);
}

function renderPfOrders() {
  const list = state.orders.slice().reverse();
  if (!list.length) {
    el.pfOrdersCard.hidden = true;
    el.pfOrdersCard.innerHTML = '';
    return;
  }
  el.pfOrdersCard.hidden = false;
  const shown = list.slice(0, 8);
  el.pfOrdersCard.innerHTML = `<div class="section-head"><div><p class="eyebrow">Open orders</p><h2 class="panel-title">Working limits <span class="count-chip">${list.length}</span></h2></div></div><div class="pf-orders">${shown.map(orderRowHtml).join('')}</div>${list.length > shown.length ? `<p class="order-more">+ ${list.length - shown.length} more working</p>` : ''}`;
}

function renderPortfolioHero(m, immediate) {
  animateNumber(el.pfEquity, m.equity, fmtUSD, { immediate, duration: 620 });
  el.pfTotalPill.textContent = `Total ${fmtSignedUSD(m.totalReturn)} (${fmtSignedPct(m.totalReturnPct)})`;
  applyDirClass(el.pfTotalPill, 'equity-delta', dirOf(m.totalReturn));
  el.pfDayPill.textContent = `Today ${fmtSignedUSD(m.dayChange)} (${fmtSignedPct(m.dayChangePct)})`;
  applyDirClass(el.pfDayPill, 'hero-pill', dirOf(m.dayChange));
  el.pfUnrealizedPill.textContent = `Unrealized ${fmtSignedUSD(m.unrealizedPnl)}`;
  applyDirClass(el.pfUnrealizedPill, 'hero-pill', dirOf(m.unrealizedPnl));
  el.pfRealizedPill.textContent = `Realized ${fmtSignedUSD(m.realizedPnl)}`;
  applyDirClass(el.pfRealizedPill, 'hero-pill', dirOf(m.realizedPnl));
  el.pfInvested.textContent = fmtUSD(m.holdingsValue);
  el.pfCash.textContent = fmtUSD(m.cash);
  const investedPct = clamp(m.investedPct, 0, 100);
  el.allocInvested.style.width = `${investedPct}%`;
  el.allocCash.style.width = `${100 - investedPct}%`;
  const count = m.positions.length;
  let note;
  if (!count) {
    note = '100% in cash. Ready when you are.';
  } else {
    note = `${Math.round(investedPct)}% invested across ${count} position${count === 1 ? '' : 's'} · ${fmtUSD(m.buyingPower)} buying power`;
    if (m.reservedCash > 0.004) note += ` · ${fmtUSD(m.reservedCash)} reserved for open orders`;
  }
  el.allocNote.textContent = note;
}

function renderBenchmark(m) {
  const you = m.totalReturnPct;
  const sp = m.hasBenchmark ? m.benchmarkPct : 0;
  const alpha = m.hasBenchmark ? m.alpha : 0;
  if (m.hasBenchmark) {
    if (Math.abs(alpha) < 0.005) el.alphaPill.textContent = 'Even with the Street';
    else el.alphaPill.textContent = `${alpha > 0 ? 'Ahead' : 'Behind'} by ${Math.abs(alpha).toFixed(2)}%`;
    applyDirClass(el.alphaPill, 'alpha-pill', dirOf(alpha));
  } else {
    el.alphaPill.textContent = 'Warming up';
    applyDirClass(el.alphaPill, 'alpha-pill', 'flat');
  }
  el.benchSub.innerHTML = m.hasBenchmark
    ? `You’re ${fmtSignedPct(m.totalReturnPct)} since ${escapeHtml(fmtLongDateEt(state.start.ts))}, versus the S&amp;P 500’s ${fmtSignedPct(m.benchmarkPct)}.`
    : 'Your return since day one, measured against the index.';

  const maxAbs = Math.max(Math.abs(you), Math.abs(sp), 0.5);
  const span = Math.max(2, Math.ceil((maxAbs * 1.35) / 2) * 2);
  el.raceLeft.textContent = `-${span}%`;
  el.raceRight.textContent = `+${span}%`;
  const setBar = (barEl, value) => {
    const scaled = clamp(value / span, -1, 1) * 50;
    if (scaled >= 0) {
      barEl.style.left = '50%';
      barEl.style.width = `${scaled}%`;
    } else {
      barEl.style.left = `${50 + scaled}%`;
      barEl.style.width = `${-scaled}%`;
    }
  };
  setBar(el.raceYouBar, you);
  setBar(el.raceSpBar, sp);
  el.raceYouPct.textContent = fmtSignedPct(you);
  el.raceSpPct.textContent = m.hasBenchmark ? fmtSignedPct(sp) : '—';
}

function renderRank(m, animate = false) {
  const rank = getRank(state.xp);
  const progressPct = Math.round(rank.progress * 100);
  el.rankName.textContent = rank.current.name;
  el.rankXp.textContent = `${Math.round(state.xp).toLocaleString('en-US')} XP`;
  el.rankBar.style.width = `${progressPct}%`;
  el.rankProgress.setAttribute('aria-valuenow', String(progressPct));
  el.rankProgress.setAttribute('aria-valuetext', `${rank.current.name}, ${Math.round(state.xp)} XP`);
  el.rankNext.textContent = rank.next
    ? `${rank.xpToNext.toLocaleString('en-US')} XP to ${rank.next.name}`
    : 'Top rank reached — you’re a Market Wizard.';

  const doneCount = ACHIEVEMENTS.filter((a) => state.achievements[a.id]).length;
  el.goalsCount.textContent = `${doneCount} / ${ACHIEVEMENTS.length}`;
  const goalsSig = ACHIEVEMENTS.map((a) => (state.achievements[a.id] ? '1' : '0')).join('');
  if (goalsSig !== lastGoalsSig) {
    lastGoalsSig = goalsSig;
    el.goalsList.innerHTML = ACHIEVEMENTS.map((a) => {
      const done = Boolean(state.achievements[a.id]);
      return `<li class="goal${done ? ' is-done' : ''}">
          <span class="goal-check" aria-hidden="true"><svg viewBox="0 0 20 20" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m3.6 10.4 4 4 8.8-9.4"/></svg></span>
          <div class="goal-copy">${done ? '<span class="sr-only">Completed. </span>' : ''}<b>${escapeHtml(a.title)}</b><span>${escapeHtml(a.desc)}</span></div>
          <em class="goal-xp">+${a.xp} XP</em>
        </li>`;
    }).join('');
    if (animate && !reduceMotion()) stagger(el.goalsList, '.goal', 20);
  }
}

function renderPortfolio({ first = false, live = false, force = false } = {}) {
  const m = computeMetrics(state, quotes);
  const immediate = first || !pfMounted;
  renderPortfolioHero(m, immediate);
  renderBenchmark(m);
  renderRank(m, !first && !live && !reduceMotion());

  const posSig = m.positions.map((p) => `${p.symbol}:${p.qty}:${p.avgCost}`).join('|');
  if (posSig !== lastPosSig || force) {
    lastPosSig = posSig;
    el.posCount.textContent = String(m.positions.length);
    el.positionsWrap.innerHTML = positionsHtml(m);
    if (!first && !live && !reduceMotion()) stagger(el.positionsWrap, '[data-stagger]', 22);
  } else {
    el.posCount.textContent = String(m.positions.length);
    if (live) updatePositionCells(m);
  }

  const actSig = `${state.transactions.length}|${state.transactions[0]?.id || ''}|${activityExpanded ? 'all' : 'short'}`;
  if (actSig !== lastActSig || force) {
    lastActSig = actSig;
    renderActivityList(!first && !live && !reduceMotion());
  }

  const ordersSig = state.orders.map((o) => o.id).join('|');
  if (ordersSig !== lastOrdersSig || force) {
    lastOrdersSig = ordersSig;
    renderPfOrders();
  }
}

/* --------------------------- views & modals ------------------------- */

function moveNavThumb() {
  const active = el.nav.querySelector('.nav-item.is-active');
  if (!active) return;
  el.nav.style.setProperty('--thumb-x', `${active.offsetLeft}px`);
  el.nav.style.setProperty('--thumb-w', `${active.offsetWidth}px`);
}

function setView(view, { scroll = false } = {}) {
  const target = view === 'portfolio' ? 'portfolio' : view === 'settings' ? 'settings' : 'trade';
  const changed = target !== currentView;
  currentView = target;
  for (const item of el.navItems) {
    const on = item.dataset.view === target;
    item.classList.toggle('is-active', on);
    if (on) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  el.viewTrade.hidden = target !== 'trade';
  el.viewPortfolio.hidden = target !== 'portfolio';
  el.viewSettings.hidden = target !== 'settings';
  el.viewTrade.classList.toggle('is-active', target === 'trade');
  el.viewPortfolio.classList.toggle('is-active', target === 'portfolio');
  el.viewSettings.classList.toggle('is-active', target === 'settings');
  if (changed) {
    const activeView =
      target === 'trade' ? el.viewTrade : target === 'portfolio' ? el.viewPortfolio : el.viewSettings;
    activeView.style.animation = 'none';
    void activeView.offsetWidth;
    activeView.style.animation = '';
  }
  moveNavThumb();
  if (target === 'portfolio') {
    renderPortfolio({ first: !pfMounted, force: false });
    pfMounted = true;
  } else if (chart && chart.data) {
    chart.render({ animate: false });
  }
  if (scroll) {
    try {
      window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  }
}

function goTrade(symbol, { side = null } = {}) {
  if (symbol) selectSymbol(symbol);
  if (side && side !== tx.side) setSide(side);
  if (currentView !== 'trade') setView('trade', { scroll: true });
  else if (side) renderTicket();
}

function isTypingTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

const FOCUSABLE =
  'button:not([disabled]):not([hidden]), [href], input:not([disabled]):not([hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function modalFocusables(overlay) {
  return $$(FOCUSABLE, overlay).filter((node) => !node.hidden && node.offsetParent !== null);
}

function trapTab(event) {
  if (!modalState) return;
  const items = modalFocusables(modalState.overlay);
  if (!items.length) {
    event.preventDefault();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (event.shiftKey) {
    if (active === first || !modalState.overlay.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (active === last || !modalState.overlay.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

function openModal(overlay, { dismissible = true, onDismiss = null, initialFocus = null } = {}) {
  if (modalState) closeModal(false);
  modalState = {
    overlay,
    dismissible,
    onDismiss,
    previous: document.activeElement instanceof HTMLElement ? document.activeElement : null,
  };
  overlay.hidden = false;
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => {
    const target = initialFocus && !initialFocus.hidden ? initialFocus : modalFocusables(overlay)[0];
    if (target) target.focus({ preventScroll: true });
  });
}

function closeModal(restoreFocus = true) {
  if (!modalState) return;
  const { overlay, previous } = modalState;
  modalState = null;
  overlay.hidden = true;
  document.body.classList.remove('modal-open');
  if (restoreFocus && previous && document.contains(previous)) {
    try {
      previous.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }
}

function dismissModal() {
  if (!modalState || !modalState.dismissible) return;
  const { onDismiss } = modalState;
  if (onDismiss) onDismiss();
  else closeModal(true);
}

/* ----------------------------- intro flow --------------------------- */

let introMode = 'first';

function openIntro(mode = 'help') {
  introMode = mode;
  const first = mode === 'first';
  el.introClose.hidden = first;
  el.introCtaText.textContent = first ? 'Claim $100,000' : 'Back to trading';
  openModal(el.introOverlay, {
    dismissible: !first,
    onDismiss: () => closeModal(true),
    initialFocus: el.introCta,
  });
}

function onIntroCta() {
  if (introMode === 'first' && !state.onboarded) {
    state.onboarded = true;
    state.start = { ts: now(), equity: STARTING_CASH, sp500: currentSp500(), date: etDateKey(now()) };
    state.day = { date: etDateKey(now()), baseline: STARTING_CASH };
    lastPosSig = '';
    lastActSig = '';
    lastOrdersSig = '';
    lastGoalsSig = '';
    persist();
    closeModal(true);
    renderAfterStateChange();
    toast({
      kind: 'achievement',
      icon: 'sparkles',
      title: 'Welcome to OpenBell',
      body: `You have <b>${fmtUSD(STARTING_CASH)}</b> in virtual cash. Pick a stock, choose your share count and place your first trade.`,
      ttl: 5600,
    });
    announce('Account ready. One hundred thousand dollars in virtual cash.');
  } else {
    closeModal(true);
  }
}

/* ------------------------------ reset flow -------------------------- */

function openReset() {
  openModal(el.resetOverlay, {
    dismissible: true,
    onDismiss: () => closeModal(true),
    initialFocus: el.resetCancel,
  });
}

function doReset() {
  const sp = currentSp500();
  state = resetState({ keepOnboarded: true, sp500: sp, now: now() });
  selected = state.selected || stockMeta[0]?.symbol || 'NVDA';
  state.selected = selected;

  tx = { side: 'buy', type: 'market', qty: '1', limit: '' };
  el.qtyInput.value = '1';
  el.limitInput.value = '';
  el.watchSearch.value = '';
  watchFilter = '';
  tradeSuccess = null;
  clearTimeout(successTimer);
  trading = false;
  activityExpanded = false;
  chartRange = '1D';
  chartCache.clear();
  chartReqId += 1;
  lastPosSig = '';
  lastActSig = '';
  lastOrdersSig = '';
  lastGoalsSig = '';
  pfMounted = false;

  closeModal(false);
  persist();
  setRangeTabs('1D');
  if (watchBuilt) renderWatchlist();
  renderStockHead({ immediate: true });
  renderStats();
  loadChart({ animate: !reduceMotion(), force: true });
  renderAfterStateChange();
  setView('trade', { scroll: true });

  toast({
    kind: 'achievement',
    icon: 'refresh',
    title: 'Fresh start',
    body: `Back to <b>${fmtUSD(STARTING_CASH)}</b> in virtual cash. Your race against the S&amp;P 500 starts now.`,
    ttl: 5400,
  });
  announce('Portfolio reset. One hundred thousand dollars in virtual cash.');
}

/* ------------------------------- events ----------------------------- */

function bindEvents() {
  $('.brand').addEventListener('click', () => setView('trade'));
  for (const item of el.navItems) item.addEventListener('click', () => setView(item.dataset.view));

  el.helpBtn.addEventListener('click', () => openIntro('help'));
  el.howToBtn.addEventListener('click', () => openIntro('help'));
  el.addTradeBtn.addEventListener('click', () => setView('trade', { scroll: true }));
  el.resetBtn.addEventListener('click', openReset);

  // Tape & watchlist
  el.tapeTrack.addEventListener('click', (event) => {
    const item = event.target.closest('.tape-item[data-symbol]');
    if (!item || item.classList.contains('is-index') || item.closest('[aria-hidden="true"]')) return;
    selectSymbol(item.dataset.symbol);
    if (currentView !== 'trade') setView('trade', { scroll: true });
  });
  el.watchList.addEventListener('click', (event) => {
    if (event.target.closest('[data-retry-market]')) {
      renderWatchSkeleton();
      loadInitial();
      return;
    }
    const row = event.target.closest('.watch-row');
    if (row && row.dataset.symbol) selectSymbol(row.dataset.symbol);
  });
  el.watchSearch.addEventListener('input', () => {
    watchFilter = el.watchSearch.value.trim().toLowerCase();
    applyWatchFilter();
  });
  el.watchSearch.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      const first = el.watchList.querySelector('.watch-row:not([hidden])');
      if (first) {
        event.preventDefault();
        selectSymbol(first.dataset.symbol);
        el.watchSearch.blur();
      }
    } else if (event.key === 'Escape' && el.watchSearch.value) {
      event.stopPropagation();
      el.watchSearch.value = '';
      watchFilter = '';
      applyWatchFilter();
    }
  });

  // Chart ranges
  el.rangeTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('.range-tab');
    if (tab) setRange(tab.dataset.range);
  });

  // Order ticket
  el.sideToggle.addEventListener('click', (event) => {
    const btn = event.target.closest('.seg-btn');
    if (btn && !btn.disabled) setSide(btn.dataset.value);
  });
  el.typeToggle.addEventListener('click', (event) => {
    const btn = event.target.closest('.seg-btn');
    if (btn && !btn.disabled) setType(btn.dataset.value);
  });
  el.qtyMinus.addEventListener('click', () => setQty(Math.max(1, parseQty(tx.qty) - 1)));
  el.qtyPlus.addEventListener('click', () => setQty(Math.min(MAX_QTY, parseQty(tx.qty) + 1)));
  el.qtyInput.addEventListener('input', () => {
    const clean = sanitizeQtyInput(el.qtyInput.value);
    if (el.qtyInput.value !== clean) el.qtyInput.value = clean;
    tx.qty = clean;
    if (tradeSuccess) {
      tradeSuccess = null;
      clearTimeout(successTimer);
    }
    renderTicket();
  });
  el.qtyInput.addEventListener('blur', () => {
    if (parseQty(tx.qty) < 1) setQty(1);
  });
  el.qtyInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitTrade();
    }
  });
  el.quickRow.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-pct]');
    if (btn && !btn.disabled) applyQuickPct(Number(btn.dataset.pct));
  });
  el.limitInput.addEventListener('input', () => {
    const clean = sanitizeLimitInput(el.limitInput.value);
    if (el.limitInput.value !== clean) el.limitInput.value = clean;
    tx.limit = clean;
    if (tradeSuccess) {
      tradeSuccess = null;
      clearTimeout(successTimer);
    }
    renderTicket();
  });
  el.limitInput.addEventListener('blur', () => {
    const n = parseLimit(tx.limit);
    if (Number.isFinite(n) && n > 0) {
      tx.limit = fmtLimitPrice(n);
      el.limitInput.value = tx.limit;
      renderTicket();
    }
  });
  el.limitInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitTrade();
    }
  });
  el.tradeBtn.addEventListener('click', () => submitTrade());

  // Open orders (trade side card + portfolio card)
  for (const host of [el.tradeOrdersCard, el.pfOrdersCard]) {
    host.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-cancel-order]');
      if (btn) cancelOrderById(btn.dataset.cancelOrder);
    });
  }

  // Portfolio links
  el.positionsWrap.addEventListener('click', (event) => {
    const sellBtn = event.target.closest('[data-sell-symbol]');
    if (sellBtn) {
      goTrade(sellBtn.dataset.sellSymbol, { side: 'sell' });
      return;
    }
    const link = event.target.closest('[data-trade-symbol]');
    if (link) {
      goTrade(link.dataset.tradeSymbol);
      return;
    }
    if (event.target.closest('[data-goto-trade]')) setView('trade', { scroll: true });
  });
  el.activityToggle.addEventListener('click', () => {
    activityExpanded = !activityExpanded;
    lastActSig = '';
    renderPortfolio();
  });

  // Intro + reset overlays
  el.introCta.addEventListener('click', onIntroCta);
  el.introClose.addEventListener('click', () => dismissModal());
  el.introBackdrop.addEventListener('click', () => dismissModal());
  el.resetCancel.addEventListener('click', () => dismissModal());
  el.resetBackdrop.addEventListener('click', () => dismissModal());
  el.resetConfirm.addEventListener('click', doReset);

  // Keyboard shortcuts
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modalState) {
      event.preventDefault();
      dismissModal();
      return;
    }
    if (event.key === 'Tab' && modalState) {
      trapTab(event);
      return;
    }
    if (modalState) return;
    if (
      event.key === '/' &&
      !isTypingTarget(event.target) &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      event.preventDefault();
      if (currentView !== 'trade') setView('trade');
      el.watchSearch.focus();
      el.watchSearch.select?.();
      return;
    }
    const tab = event.target instanceof Element ? event.target.closest('.range-tab') : null;
    if (tab && ['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const idx = Math.max(0, RANGE_ORDER.indexOf(tab.dataset.range));
      let next = idx;
      if (event.key === 'ArrowRight') next = (idx + 1) % RANGE_ORDER.length;
      else if (event.key === 'ArrowLeft') next = (idx - 1 + RANGE_ORDER.length) % RANGE_ORDER.length;
      else if (event.key === 'Home') next = 0;
      else next = RANGE_ORDER.length - 1;
      const target = el.rangeTabs.querySelector(`.range-tab[data-range="${RANGE_ORDER[next]}"]`);
      if (target) {
        target.focus();
        setRange(RANGE_ORDER[next]);
      }
    }
  });

  window.addEventListener('resize', () => moveNavThumb());
  window.addEventListener('online', () => refreshMarket(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    moveNavThumb();
    updateMarketPill();
    if (hasSnapshot || bootFailed) refreshMarket();
  });
}

/* -------------------------------- boot ------------------------------ */

function init() {
  const loaded = loadState();
  state = loaded || createInitialState({ onboarded: false });
  selected = typeof state.selected === 'string' && state.selected ? state.selected : 'NVDA';
  tx = { side: 'buy', type: 'market', qty: '1', limit: '' };

  initUI({
    onChange: () => {
      moveNavThumb();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => moveNavThumb()).catch(() => {});
      }
    },
    onAnnounce: (message) => announce(message),
    onReset: (changed) => {
      moveNavThumb();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => moveNavThumb()).catch(() => {});
      }
      if (changed) {
        toast({
          kind: 'neutral',
          icon: 'refresh',
          title: 'Appearance reset',
          body: 'Theme, accent, type and accessibility settings are back to their defaults.',
          ttl: 3600,
        });
        announce('Appearance settings reset to defaults.');
      }
    },
    onSaveError: () => {
      toast({
        kind: 'alert',
        icon: 'alert',
        title: 'Preferences won’t be saved',
        body: 'This browser is blocking local storage, so appearance changes only last until you reload.',
        ttl: 6000,
      });
    },
  });

  bindEvents();
  initChart();
  renderWatchSkeleton();
  renderIdle();
  updateMarketPill();
  updateLiveChip();
  moveNavThumb();
  requestAnimationFrame(moveNavThumb);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => moveNavThumb()).catch(() => {});
  }
  tickTimer = setInterval(onTick, 1000);

  if (!state.onboarded) openIntro('first');
  loadInitial();
}

init();

