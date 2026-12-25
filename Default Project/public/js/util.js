/* Small shared helpers: formatting, time zones and DOM niceties. */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export const reduceMotion = () => {
  if (typeof document !== 'undefined') {
    const mode = document.documentElement.dataset.motion;
    if (mode === 'reduced') return true;
    if (mode === 'full') return false;
  }
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
};

/* ----------------------------- numbers ----------------------------- */

const usd0 = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const numFmt = (min, max) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });

const n2 = numFmt(2, 2);
const n0 = numFmt(0, 0);
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/** Direction based on the value as it would be displayed (two decimals). */
export function dirOf(value) {
  const rounded = round2(Number(value) || 0);
  if (rounded > 0) return 'up';
  if (rounded < 0) return 'down';
  return 'flat';
}

export function fmtUSD(value) {
  const v = Number(value) || 0;
  return usd0.format(v);
}

/** +$12.30 / -$4.10, with two decimals. */
export function fmtSignedUSD(value) {
  const v = round2(Number(value) || 0);
  if (v === 0) return usd0.format(0);
  return `${v > 0 ? '+' : '-'}${usd0.format(Math.abs(v))}`;
}

/** 1,234.50 (no currency symbol). */
export function fmtNum(value, decimals = 2) {
  return (decimals === 0 ? n0 : n2).format(Number(value) || 0);
}

/** +1.23% / -0.45% */
export function fmtSignedPct(value, decimals = 2) {
  const v = Number(value) || 0;
  const rounded = Number(v.toFixed(decimals));
  if (rounded === 0) return `${(0).toFixed(decimals)}%`;
  return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded).toFixed(decimals)}%`;
}

export function fmtPct(value, decimals = 2) {
  return `${(Number(value) || 0).toFixed(decimals)}%`;
}

export function fmtVolume(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return compact.format(Number(value));
}

export function fmtCompactUSD(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
  return fmtUSD(value);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

/* -------------------------- Eastern time --------------------------- */

const etDateTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function etParts(ts = Date.now()) {
  const out = {};
  for (const part of etDateTime.formatToParts(new Date(ts))) {
    if (part.type !== 'literal') out[part.type] = Number(part.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
  };
}

export function etDateKey(ts = Date.now()) {
  const p = etParts(ts);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

const fmtTimeET = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
});
const fmtTimeShortET = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const fmtDayET = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
});
const fmtWeekdayDayET = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});
const fmtLongDateET = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});
const fmtFullET = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** 4:00 PM */
export function fmtTimeEt(ts) {
  return fmtTimeShortET.format(new Date(ts));
}

/** Dec 24 */
export function fmtDayEt(ts) {
  return fmtDayET.format(new Date(ts));
}

/** Mon, Dec 21 */
export function fmtWeekdayEt(ts) {
  return fmtWeekdayDayET.format(new Date(ts));
}

/** Thu, Dec 24 */
export function fmtLongDateEt(ts) {
  return fmtLongDateET.format(new Date(ts));
}

/** Thu, Dec 24, 4:00 PM ET */
export function fmtSessionEt(ts) {
  return `${fmtFullET.format(new Date(ts))} ET`;
}

/** Today · 2:32 PM ET  or  Dec 23 · 10:15 AM ET */
export function fmtTradeWhen(ts, nowMs = Date.now()) {
  const time = `${fmtTimeShortET.format(new Date(ts))} ET`;
  if (etDateKey(ts) === etDateKey(nowMs)) return `Today · ${time}`;
  return `${fmtDayET.format(new Date(ts))} · ${time}`;
}

/** Compact countdown: 2d 9h · 4h 05m · 12m 08s · 34s */
export function fmtCountdown(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

export function fmtCountdownLong(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const parts = [];
  if (days) parts.push(`${days} day${days === 1 ? '' : 's'}`);
  if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`);
  if (!days) parts.push(`${minutes} min`);
  return parts.join(' ');
}

/* --------------------------- DOM helpers --------------------------- */

const numberStates = new WeakMap();

/**
 * Tween the numeric value shown in an element. If the element has no previous
 * value stored (or reduced motion is on), the final value is shown immediately.
 */
export function animateNumber(el, to, format, { duration = 520, immediate = false, from } = {}) {
  if (!el) return;
  const target = Number.isFinite(Number(to)) ? Number(to) : 0;
  const state = numberStates.get(el);
  const stored = from !== undefined ? Number(from) : state ? state.current : Number(el.dataset.value);
  const canAnimate = Number.isFinite(stored) && !immediate && !reduceMotion() && Math.abs(target - stored) >= 0.005;

  if (state) {
    cancelAnimationFrame(state.raf);
    numberStates.delete(el);
  }

  if (!canAnimate) {
    el.textContent = format(target);
    el.dataset.value = String(target);
    return;
  }

  const startValue = stored;
  const startedAt = performance.now();
  const next = { current: startValue, raf: 0 };

  const tick = (now) => {
    const t = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    next.current = startValue + (target - startValue) * eased;
    el.textContent = format(next.current);
    el.dataset.value = String(next.current);
    if (t < 1) {
      next.raf = requestAnimationFrame(tick);
      numberStates.set(el, next);
    } else {
      el.textContent = format(target);
      el.dataset.value = String(target);
      numberStates.delete(el);
    }
  };
  next.raf = requestAnimationFrame(tick);
  numberStates.set(el, next);
}

/** Set an element's text immediately and store its numeric anchor. */
export function setNumber(el, value, format) {
  if (!el) return;
  numberStates.delete(el);
  el.textContent = format(Number(value) || 0);
  el.dataset.value = String(Number(value) || 0);
}

const flashTimers = new WeakMap();

/** Re-trigger a CSS animation class such as flash-up / flash-down. */
export function flashClass(el, cls, ms = 720) {
  if (!el) return;
  el.classList.remove('flash-up', 'flash-down');
  // Force a reflow so the animation restarts even on back-to-back ticks.
  void el.offsetWidth;
  el.classList.add(cls);
  const timers = flashTimers.get(el) || new Map();
  clearTimeout(timers.get(cls));
  timers.set(
    cls,
    setTimeout(() => {
      el.classList.remove(cls);
      timers.delete(cls);
    }, ms),
  );
  flashTimers.set(el, timers);
}

export function stagger(container, selector = '[data-stagger]', step = 26) {
  if (reduceMotion()) return;
  $$(selector, container).forEach((el, index) => {
    el.style.setProperty('--stagger', `${Math.min(index * step, 260)}ms`);
    el.classList.add('stagger-in');
  });
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function debounce(fn, wait = 120) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}
