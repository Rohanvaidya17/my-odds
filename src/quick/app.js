// Shared helpers and state for the phone app.

export const $ = (id) => document.getElementById(id);

/** Escape user text (player names, notes, game names) before it goes into HTML. */
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Small per-device conveniences (last seat, table size). Never the only copy of real data. */
export const local = {
  get(k, d) { try { const v = localStorage.getItem('myodds.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('myodds.' + k, JSON.stringify(v)); } catch {} },
};

export const app = {
  cards: Array(7).fill(null), // 0-1 your hand, 2-6 board
  tableSize: local.get('size', 9),
  seat: local.get('seat', 'BTN'),
};

const listeners = {};
export const on = (name, fn) => (listeners[name] ||= new Set()).add(fn);
export const emit = (name, x) => listeners[name]?.forEach((fn) => fn(x));

export const STYLES = [
  { id: 'any', label: 'Plays any cards', short: 'plays anything', pct: 100 },
  { id: 'loose', label: 'Plays lots of hands', short: 'plays lots', pct: 60 },
  { id: 'normal', label: 'Average', short: 'average', pct: 40 },
  { id: 'tight', label: 'Plays only good hands', short: 'picky', pct: 20 },
  { id: 'vtight', label: 'Plays only great hands', short: 'very picky', pct: 10 },
];
export const AGGR = [
  { id: 'passive', label: 'Mostly checks and calls' },
  { id: 'normal', label: 'Normal betting' },
  { id: 'aggressive', label: 'Bets and raises a lot' },
];
export const styleOf = (p) => STYLES.find((s) => s.id === p.style) || STYLES[2];
export const aggrOf = (p) => AGGR.find((a) => a.id === p.aggr) || AGGR[1];

/** "+120" / "−45" with no currency symbol, so it works for any stakes. */
export const signed = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(Math.round(x)).toLocaleString();
export const amount = (x) => Math.round(x).toLocaleString();

/* ---------- small feedback helpers ---------- */

/** Short vibration on supporting phones (Android), if the user hasn't turned it off. */
export function haptic(ms = 8) {
  if (local.get('haptics', true)) navigator.vibrate?.(ms);
}

/**
 * A short message at the bottom of the screen.
 * @param {string} text plain text (never HTML)
 * @param {{label?:string, onClick?:()=>void, ms?:number}} [o] optional action button
 */
export function toast(text, o = {}) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const t = document.createElement('div');
  t.className = 'toast';
  const span = document.createElement('span');
  span.textContent = text;
  t.append(span);
  if (o.label) {
    const b = document.createElement('button');
    b.textContent = o.label;
    b.onclick = () => { o.onClick?.(); t.remove(); };
    t.append(b);
  }
  host.append(t);
  setTimeout(() => t.remove(), o.ms ?? (o.label ? 10000 : 2600));
}
