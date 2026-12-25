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
  { id: 'any', label: 'Any two cards', short: 'Any hand', pct: 100 },
  { id: 'loose', label: 'Loose', short: 'Loose', pct: 60 },
  { id: 'normal', label: 'Normal', short: 'Normal', pct: 40 },
  { id: 'tight', label: 'Tight', short: 'Tight', pct: 20 },
  { id: 'vtight', label: 'Very tight', short: 'Very tight', pct: 10 },
];
export const AGGR = [
  { id: 'passive', label: 'Passive' },
  { id: 'normal', label: 'Normal' },
  { id: 'aggressive', label: 'Aggressive' },
];
export const styleOf = (p) => STYLES.find((s) => s.id === p.style) || STYLES[2];
export const aggrOf = (p) => AGGR.find((a) => a.id === p.aggr) || AGGR[1];

/** "+120" / "−45" with no currency symbol, so it works for any stakes. */
export const signed = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(Math.round(x)).toLocaleString();
export const amount = (x) => Math.round(x).toLocaleString();
