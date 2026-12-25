/* OpenBell — appearance preferences (theme, accent, typography, density, motion).
   Stored separately from the portfolio so a reset keeps the interface customizations. */

import { $, $$ } from './util.js';

const STORAGE_KEY = 'openbell:ui:v1';

export const DEFAULT_PREFS = Object.freeze({
  theme: 'system', // system | light | dark
  accent: 'emerald', // emerald | ocean | violet | rose | amber
  palette: 'standard', // standard | cb
  font: 'geist', // geist | grotesk | editorial
  density: 'comfortable', // comfortable | compact
  motion: 'system', // system | full | reduced
  tape: 'on', // on | off
});

const VALUES = {
  theme: ['system', 'light', 'dark'],
  accent: ['emerald', 'ocean', 'violet', 'rose', 'amber'],
  palette: ['standard', 'cb'],
  font: ['geist', 'grotesk', 'editorial'],
  density: ['comfortable', 'compact'],
  motion: ['system', 'full', 'reduced'],
  tape: ['on', 'off'],
};

const THEME_COLORS = { light: '#f4f6f8', dark: '#090c11' };

export function normalizePrefs(raw) {
  const out = { ...DEFAULT_PREFS };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of Object.keys(VALUES)) {
    if (VALUES[key].includes(raw[key])) out[key] = raw[key];
  }
  return out;
}

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return normalizePrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

function systemDark() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(prefs) {
  if (prefs.theme === 'dark' || prefs.theme === 'light') return prefs.theme;
  return systemDark() ? 'dark' : 'light';
}

export function applyPrefs(prefs) {
  const root = document.documentElement;
  const theme = resolveTheme(prefs);
  root.dataset.theme = theme;
  root.dataset.accent = prefs.accent;
  root.dataset.palette = prefs.palette;
  root.dataset.font = prefs.font;
  root.dataset.density = prefs.density;
  root.dataset.motion = prefs.motion;
  root.dataset.tape = prefs.tape;
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[theme]);
  return theme;
}

function syncControls(prefs) {
  for (const btn of $$('[data-ui-option]')) {
    const on = prefs[btn.dataset.uiOption] === btn.dataset.value;
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    btn.tabIndex = on ? 0 : -1;
  }
  for (const sw of $$('[data-ui-switch]')) {
    const key = sw.dataset.uiSwitch;
    sw.setAttribute('aria-checked', prefs[key] === 'on' ? 'true' : 'false');
  }
}

function optionLabel(btn) {
  return btn.dataset.uiLabel || btn.textContent.replace(/\s+/g, ' ').trim();
}

export function initUI({ onChange = null, onAnnounce = null, onReset = null, onSaveError = null } = {}) {
  let prefs = loadPrefs();
  let theme = applyPrefs(prefs);
  let warned = false;
  syncControls(prefs);

  const view = $('#viewSettings');
  const resetBtn = $('#settingsReset');

  function commit(next, { silent = false } = {}) {
    const prev = prefs;
    const nextPrefs = normalizePrefs(next);
    if (JSON.stringify(prev) === JSON.stringify(nextPrefs)) return false;
    prefs = nextPrefs;
    theme = applyPrefs(prefs);
    syncControls(prefs);
    if (!savePrefs(prefs) && !warned) {
      warned = true;
      if (onSaveError) onSaveError();
    }
    if (!silent && onChange) onChange({ prefs, prev, theme });
    return true;
  }

  if (view) {
    view.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      const option = target.closest('[data-ui-option]');
      if (option && view.contains(option)) {
        const key = option.dataset.uiOption;
        const value = option.dataset.value;
        if (!VALUES[key] || !VALUES[key].includes(value)) return;
        if (prefs[key] === value) return;
        commit({ ...prefs, [key]: value });
        if (onAnnounce) onAnnounce(`${optionLabel(option)} selected`);
        return;
      }

      const sw = target.closest('[data-ui-switch]');
      if (sw && view.contains(sw)) {
        const key = sw.dataset.uiSwitch;
        if (!(key in DEFAULT_PREFS)) return;
        const nextValue = prefs[key] === 'on' ? 'off' : 'on';
        commit({ ...prefs, [key]: nextValue });
        if (onAnnounce) {
          const group = sw.closest('.setting-row');
          const label = group ? group.querySelector('.setting-label')?.textContent.trim() : key;
          onAnnounce(`${label || key} ${nextValue === 'on' ? 'on' : 'off'}`);
        }
      }
    });

    // Arrow-key navigation inside radio groups, matching native radio behaviour.
    view.addEventListener('keydown', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const option = target ? target.closest('[data-ui-option]') : null;
      if (!option) return;
      const group = option.closest('[role="radiogroup"]');
      if (!group) return;
      const items = $$('[data-ui-option]', group);
      const idx = items.indexOf(option);
      if (idx < 0) return;
      let next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (idx + 1) % items.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (idx - 1 + items.length) % items.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = items.length - 1;
      if (next === null) return;
      event.preventDefault();
      const pick = items[next];
      pick.focus();
      pick.click();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      const changed = commit({ ...DEFAULT_PREFS });
      if (onReset) onReset(changed);
    });
  }

  // Follow the operating system while Theme is on "System".
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const onSystemTheme = () => {
    if (prefs.theme !== 'system') return;
    const nextTheme = applyPrefs(prefs);
    if (nextTheme === theme) return;
    theme = nextTheme;
    if (onChange) onChange({ prefs, prev: prefs, theme, system: true });
  };
  if (mq) {
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onSystemTheme);
    else if (typeof mq.addListener === 'function') mq.addListener(onSystemTheme);
  }

  // Keep tabs in sync if preferences change elsewhere.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    const prev = prefs;
    const nextPrefs = loadPrefs();
    if (JSON.stringify(prev) === JSON.stringify(nextPrefs)) return;
    prefs = nextPrefs;
    theme = applyPrefs(prefs);
    syncControls(prefs);
    if (onChange) onChange({ prefs, prev, theme, external: true });
  });

  return {
    getPrefs: () => ({ ...prefs }),
    getTheme: () => theme,
    reset: () => commit({ ...DEFAULT_PREFS }),
  };
}
