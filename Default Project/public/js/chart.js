/* Hand-drawn SVG price chart + tiny watchlist sparklines. No chart library. */

import {
  fmtDayEt,
  fmtNum,
  fmtSignedPct,
  fmtTimeEt,
  fmtUSD,
  fmtWeekdayEt,
  reduceMotion,
} from './util.js';

/* --------------------------- path helpers --------------------------- */

/** Smooth cubic path through points using monotone tangents (no overshoot). */
function monotonePath(points, precision = 2) {
  const n = points.length;
  if (n === 0) return '';
  const f = (v) => Number(v.toFixed(precision));
  if (n === 1) return `M ${f(points[0][0])} ${f(points[0][1])}`;
  if (n === 2) {
    return `M ${f(points[0][0])} ${f(points[0][1])} L ${f(points[1][0])} ${f(points[1][1])}`;
  }

  const dx = new Array(n - 1);
  const slope = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1][0] - points[i][0];
    slope[i] = (points[i + 1][1] - points[i][1]) / dx[i];
  }

  const m = new Array(n);
  m[0] = slope[0];
  m[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      m[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }

  let d = `M ${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const c1x = points[i][0] + h;
    const c1y = points[i][1] + m[i] * h;
    const c2x = points[i + 1][0] - h;
    const c2y = points[i + 1][1] - m[i + 1] * h;
    d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(points[i + 1][0])} ${f(points[i + 1][1])}`;
  }
  return d;
}

/** Tiny sparkline markup for a watchlist row. `points` is [[unixSeconds, close], ...]. */
export function sparkSvg(points, prevClose, w = 56, h = 22) {
  const closes = (points || [])
    .map((p) => (Array.isArray(p) ? Number(p[1]) : NaN))
    .filter((v) => Number.isFinite(v));
  if (closes.length === 0) closes.push(Number(prevClose) || 0, Number(prevClose) || 0);
  if (closes.length === 1) closes.push(closes[0]);

  const first = closes[0];
  const last = closes[closes.length - 1];
  const dir = last >= (Number(prevClose) || first) ? 'up' : 'down';

  let min = Math.min(...closes);
  let max = Math.max(...closes);
  if (max - min < 1e-9) {
    const wiggle = Math.max(0.25, Math.abs(max) * 0.002);
    min -= wiggle;
    max += wiggle;
  }

  const padX = 1.5;
  const padY = 3.5;
  const coords = closes.map((close, index) => [
    padX + (index / (closes.length - 1)) * (w - padX * 2),
    padY + (1 - (close - min) / (max - min)) * (h - padY * 2),
  ]);
  const d = monotonePath(coords, 2);
  const end = coords[coords.length - 1];

  return (
    `<svg class="spark-svg ${dir}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false">` +
    `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="${end[0].toFixed(2)}" cy="${end[1].toFixed(2)}" r="2.1" fill="currentColor"/>` +
    `</svg>`
  );
}

/* ------------------------- time label helpers ----------------------- */

const axisTimeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
});
const tipDayFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function axisLabel(ts, range) {
  if (range === '1D') return axisTimeFmt.format(new Date(ts));
  return fmtDayEt(ts);
}

function tipTimeLabel(ts, range) {
  if (range === '1D') return `${fmtTimeEt(ts)} ET`;
  if (range === '5D') return `${fmtWeekdayEt(ts)} · ${fmtTimeEt(ts)} ET`;
  return tipDayFmt.format(new Date(ts));
}

function axisPrice(value) {
  return fmtNum(value, 2);
}

/* ---------------------------- PriceChart ---------------------------- */

export class PriceChart {
  constructor(container, { onRetry } = {}) {
    this.el = container;
    this.onRetry = onRetry || null;
    this.data = null;
    this.layout = null;
    this.hoverIndex = null;
    this.svgW = 0;
    this.svgH = 0;
    this.isLive = false;

    this.el.classList.add('price-chart-host');
    this.el.innerHTML = `
      <div class="chart-loading" aria-hidden="true">
        <span class="skeleton skeleton-chart-line"></span>
        <span class="skeleton skeleton-chart-fill"></span>
        <span class="chart-loading-label">Loading chart…</span>
      </div>
      <svg class="price-svg" role="img" aria-label="Price history chart"></svg>
      <div class="chart-yaxis" aria-hidden="true"></div>
      <div class="chart-xaxis" aria-hidden="true"></div>
      <div class="chart-tip" hidden></div>
      <div class="chart-empty" hidden>
        <span class="chart-empty-icon" aria-hidden="true">∿</span>
        <p class="chart-empty-text">Chart history is unavailable.</p>
        <button type="button" class="text-btn chart-retry">Try again</button>
      </div>
    `;

    this.loadingEl = this.el.querySelector('.chart-loading');
    this.svg = this.el.querySelector('.price-svg');
    this.yAxis = this.el.querySelector('.chart-yaxis');
    this.xAxis = this.el.querySelector('.chart-xaxis');
    this.tip = this.el.querySelector('.chart-tip');
    this.emptyEl = this.el.querySelector('.chart-empty');
    this.emptyText = this.el.querySelector('.chart-empty-text');
    this.retryBtn = this.el.querySelector('.chart-retry');

    this.retryBtn.addEventListener('click', () => {
      if (this.onRetry) this.onRetry();
    });

    this.svg.addEventListener('pointermove', (event) => this.handlePointer(event));
    this.svg.addEventListener('pointerdown', (event) => this.handlePointer(event));
    this.svg.addEventListener('pointerleave', () => this.clearHover());
    this.svg.addEventListener('pointercancel', () => this.clearHover());

    this.resizeObserver = new ResizeObserver(() => {
      if (!this.data) return;
      const w = Math.max(1, Math.round(this.el.clientWidth));
      const h = Math.max(1, Math.round(this.el.clientHeight));
      if (w !== this.svgW || h !== this.svgH) {
        this.render({ animate: false });
        if (this.hoverIndex != null) this.updateHover();
      }
    });
    this.resizeObserver.observe(this.el);
  }

  setLoading(loading) {
    this.el.classList.toggle('is-loading', Boolean(loading));
    this.loadingEl.setAttribute('aria-hidden', loading ? 'false' : 'true');
    if (loading) {
      this.tip.hidden = true;
      this.svg.classList.remove('is-hovering');
      this.hoverIndex = null;
    }
  }

  setLive(isLive) {
    this.isLive = Boolean(isLive);
    this.svg.classList.toggle('is-live', this.isLive);
  }

  setEmpty(message = 'Chart history is unavailable.') {
    this.data = null;
    this.layout = null;
    this.hoverIndex = null;
    this.setLoading(false);
    this.emptyText.textContent = message;
    this.emptyEl.hidden = false;
    this.tip.hidden = true;
    this.el.classList.add('is-empty');
    this.svg.classList.remove('is-hovering', 'is-up', 'is-down');
    this.svg.innerHTML = '';
    this.xAxis.innerHTML = '';
    this.yAxis.innerHTML = '';
  }

  normalize(raw) {
    const points = (raw?.points || [])
      .map((p) => (Array.isArray(p) ? [Number(p[0]), Number(p[1])] : [NaN, NaN]))
      .filter(([t, c]) => Number.isFinite(t) && Number.isFinite(c) && c > 0)
      .sort((a, b) => a[0] - b[0]);

    // Remove duplicate timestamps, keeping the latest value.
    const deduped = [];
    for (const p of points) {
      if (deduped.length && deduped[deduped.length - 1][0] === p[0]) deduped[deduped.length - 1] = p;
      else deduped.push(p);
    }
    if (deduped.length === 1) deduped.unshift([deduped[0][0] - 60000, deduped[0][1]]);
    return deduped;
  }

  setData(raw, { animate = true } = {}) {
    const points = this.normalize(raw);
    if (points.length < 2) {
      this.setEmpty('Not enough history for this chart yet.');
      return;
    }
    const baseline = Number.isFinite(Number(raw?.baseline)) ? Number(raw.baseline) : points[0][1];
    this.data = {
      symbol: raw.symbol || '',
      range: raw.range || '1D',
      points,
      baseline,
    };
    this.emptyEl.hidden = true;
    this.el.classList.remove('is-empty');
    this.el.classList.remove('is-loading');
    this.hoverIndex = null;
    this.render({ animate });
  }

  /** Update values without replaying the draw-in animation. */
  updateData(raw) {
    if (!this.data) {
      this.setData(raw, { animate: false });
      return;
    }
    if (raw?.symbol && raw.symbol !== this.data.symbol) {
      this.setData(raw, { animate: true });
      return;
    }
    const points = this.normalize(raw);
    if (points.length < 2) return;
    this.data.points = points;
    this.data.baseline = Number.isFinite(Number(raw?.baseline)) ? Number(raw.baseline) : points[0][1];
    this.render({ animate: false });
    if (this.hoverIndex != null) {
      this.hoverIndex = Math.min(this.hoverIndex, points.length - 1);
      this.updateHover();
    }
  }

  render({ animate = false } = {}) {
    if (!this.data) return;
    const { points, baseline, range, symbol } = this.data;
    const n = points.length;
    const w = Math.max(240, Math.round(this.el.clientWidth));
    const h = Math.max(150, Math.round(this.el.clientHeight));
    this.svgW = w;
    this.svgH = h;

    const compact = w < 430;
    const pad = { top: 14, right: compact ? 46 : 58, bottom: 28, left: 2 };
    const plotW = Math.max(40, w - pad.left - pad.right);
    const plotH = Math.max(40, h - pad.top - pad.bottom);
    const plotRight = pad.left + plotW;
    const plotBottom = pad.top + plotH;

    const values = points.map((p) => p[1]);
    values.push(baseline);
    let min = Math.min(...values);
    let max = Math.max(...values);
    let span = max - min;
    if (span < 1e-9) {
      const padValue = Math.max(0.5, Math.abs(max) * 0.005);
      min -= padValue;
      max += padValue;
      span = max - min;
    } else {
      min -= span * 0.08;
      max += span * 0.08;
      span = max - min;
    }
    const yOf = (value) => pad.top + (1 - (value - min) / span) * plotH;
    const xOf = (index) => pad.left + (n === 1 ? 0.5 : index / (n - 1)) * plotW;

    const coords = points.map((p, index) => [xOf(index), yOf(p[1])]);
    const xs = coords.map((c) => c[0]);
    const ys = coords.map((c) => c[1]);
    const baseY = yOf(baseline);
    const last = coords[n - 1];
    const first = coords[0];

    const dir = points[n - 1][1] >= baseline ? 'up' : 'down';
    const linePath = monotonePath(coords, 2);
    const areaPath = `${linePath} L ${last[0].toFixed(2)} ${baseY.toFixed(2)} L ${first[0].toFixed(2)} ${baseY.toFixed(2)} Z`;
    const topY = Math.min(pad.top, baseY - 2).toFixed(2);
    const bottomY = Math.max(plotBottom, baseY + 2).toFixed(2);

    // Y grid + labels (4 steps, top to bottom).
    const yTicks = 4;
    let gridHtml = '';
    let yLabelsHtml = '';
    for (let i = 0; i < yTicks; i++) {
      const frac = i / (yTicks - 1);
      const value = max - span * frac;
      const y = pad.top + plotH * frac;
      gridHtml += `<line x1="${pad.left}" x2="${plotRight}" y1="${y.toFixed(2)}" y2="${y.toFixed(2)}" stroke="var(--chart-grid)" stroke-width="1"/>`;
      yLabelsHtml += `<span style="top:${y.toFixed(2)}px">${axisPrice(value)}</span>`;
    }

    // X labels.
    const tickCount = plotW < 290 ? 3 : plotW < 480 ? 4 : 5;
    const xTicks = [...new Set(Array.from({ length: tickCount }, (_, i) => Math.round(((n - 1) * i) / (tickCount - 1))))];
    const labelW = compact ? 58 : 66;
    let xLabelsHtml = '';
    for (const index of xTicks) {
      const cx = xs[index];
      const left = Math.min(Math.max(cx, labelW / 2), w - labelW / 2);
      xLabelsHtml += `<span style="left:${left.toFixed(2)}px;width:${labelW}px">${axisLabel(points[index][0], range)}</span>`;
    }

    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.svg.setAttribute('width', w);
    this.svg.setAttribute('height', h);
    this.svg.setAttribute(
      'aria-label',
      `${symbol} ${range} price chart. Latest ${fmtUSD(points[n - 1][1])}, ${fmtSignedPct(
        ((points[n - 1][1] - baseline) / baseline) * 100,
      )} versus the reference price of ${fmtUSD(baseline)}.`,
    );
    this.svg.classList.toggle('is-up', dir === 'up');
    this.svg.classList.toggle('is-down', dir === 'down');
    this.svg.classList.toggle('is-live', this.isLive);

    this.svg.innerHTML = `
      <defs>
        <linearGradient id="chartAreaGradient" gradientUnits="userSpaceOnUse" x1="0" y1="${topY}" x2="0" y2="${bottomY}">
          <stop offset="0%" stop-color="currentColor" stop-opacity="0.22"/>
          <stop offset="62%" stop-color="currentColor" stop-opacity="0.07"/>
          <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <g class="chart-grid">${gridHtml}</g>
      <line class="chart-baseline" x1="${pad.left}" x2="${plotRight}" y1="${baseY.toFixed(2)}" y2="${baseY.toFixed(2)}" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="3 5" stroke-linecap="round"/>
      <path class="chart-area" d="${areaPath}" fill="url(#chartAreaGradient)"/>
      <path class="chart-line" d="${linePath}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle class="last-halo" cx="${last[0].toFixed(2)}" cy="${last[1].toFixed(2)}" r="8" fill="currentColor" opacity="0.18"/>
      <circle class="last-dot" cx="${last[0].toFixed(2)}" cy="${last[1].toFixed(2)}" r="4" fill="currentColor" stroke="var(--surface)" stroke-width="2"/>
      <g class="chart-crosshair">
        <line class="crosshair-x" x1="0" x2="0" y1="${pad.top}" y2="${plotBottom}" stroke="var(--ink)" stroke-width="1" stroke-dasharray="2 4" opacity="0.32"/>
        <line class="crosshair-y" x1="${pad.left}" x2="${plotRight}" y1="0" y2="0" stroke="var(--ink)" stroke-width="1" stroke-dasharray="2 4" opacity="0.2"/>
        <circle class="crosshair-dot" cx="0" cy="0" r="4.5" fill="currentColor" stroke="var(--surface)" stroke-width="2"/>
      </g>
    `;

    this.yAxis.innerHTML = yLabelsHtml;
    this.xAxis.innerHTML = xLabelsHtml;
    this.layout = { pad, plotW, plotH, plotRight, plotBottom, w, h, xs, ys, points, baseline, range };
    this.tip.hidden = true;
    this.svg.classList.remove('is-hovering');
    this.hoverIndex = null;

    const line = this.svg.querySelector('.chart-line');
    const area = this.svg.querySelector('.chart-area');
    const halo = this.svg.querySelector('.last-halo');
    const dot = this.svg.querySelector('.last-dot');
    const crosshair = this.svg.querySelector('.chart-crosshair');

    if (animate && !reduceMotion() && line && area) {
      const length = line.getTotalLength();
      line.style.strokeDasharray = `${length}`;
      line.style.strokeDashoffset = `${length}`;
      line.animate(
        [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
        { duration: 760, easing: 'cubic-bezier(.22,.8,.26,1)', fill: 'forwards' },
      );
      area.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 620,
        delay: 200,
        easing: 'ease-out',
        fill: 'backwards',
      });
      if (halo) {
        halo.animate([{ opacity: 0 }, { opacity: 0.18 }], {
          duration: 300,
          delay: 640,
          easing: 'ease-out',
          fill: 'backwards',
        });
      }
      if (dot) {
        dot.animate(
          [
            { opacity: 0, transform: 'scale(0.2)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          { duration: 360, delay: 620, easing: 'cubic-bezier(.34,1.4,.5,1)', fill: 'backwards' },
        );
      }
      if (crosshair) {
        crosshair.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 250,
          delay: 520,
          easing: 'ease-out',
          fill: 'backwards',
        });
      }
    }
  }

  indexFromClientX(clientX) {
    const layout = this.layout;
    if (!layout) return null;
    const rect = this.svg.getBoundingClientRect();
    const scaleX = rect.width ? layout.w / rect.width : 1;
    const x = (clientX - rect.left) * scaleX;
    if (x < layout.pad.left - 12 || x > layout.plotRight + 12) return null;
    const ratio = (x - layout.pad.left) / layout.plotW;
    return Math.max(0, Math.min(layout.points.length - 1, Math.round(ratio * (layout.points.length - 1))));
  }

  handlePointer(event) {
    if (!this.layout || this.el.classList.contains('is-loading')) return;
    const index = this.indexFromClientX(event.clientX);
    if (index == null) {
      this.clearHover();
      return;
    }
    this.hoverIndex = index;
    this.updateHover();
  }

  updateHover() {
    const layout = this.layout;
    if (!layout || this.hoverIndex == null) return;
    const index = Math.max(0, Math.min(layout.points.length - 1, this.hoverIndex));
    const x = layout.xs[index];
    const y = layout.ys[index];
    const [ts, price] = layout.points[index];
    const changePct = ((price - layout.baseline) / layout.baseline) * 100;
    const dir = price >= layout.baseline ? 'up' : 'down';

    const crossX = this.svg.querySelector('.crosshair-x');
    const crossY = this.svg.querySelector('.crosshair-y');
    const crossDot = this.svg.querySelector('.crosshair-dot');
    if (crossX) {
      crossX.setAttribute('x1', x.toFixed(2));
      crossX.setAttribute('x2', x.toFixed(2));
    }
    if (crossY) {
      crossY.setAttribute('y1', y.toFixed(2));
      crossY.setAttribute('y2', y.toFixed(2));
    }
    if (crossDot) {
      crossDot.setAttribute('cx', x.toFixed(2));
      crossDot.setAttribute('cy', y.toFixed(2));
    }
    this.svg.classList.add('is-hovering');

    this.tip.innerHTML =
      `<span class="tip-time">${tipTimeLabel(ts, layout.range)}</span>` +
      `<span class="tip-main"><b>${fmtUSD(price)}</b><em class="${dir}">${fmtSignedPct(changePct)}</em></span>`;
    this.tip.hidden = false;

    const tw = this.tip.offsetWidth;
    const th = this.tip.offsetHeight;
    let left = x + 16;
    if (left + tw > layout.w - 6) left = x - tw - 16;
    left = Math.max(6, Math.min(layout.w - tw - 6, left));
    let top = y - th - 14;
    if (top < 4) top = y + 18;
    top = Math.max(4, Math.min(layout.h - th - 30, top));
    this.tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  clearHover() {
    this.hoverIndex = null;
    this.svg.classList.remove('is-hovering');
    this.tip.hidden = true;
  }
}
