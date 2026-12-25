// Shared table state plus a tiny change notifier.

export const SLOT_ORDER = ['h0', 'h1', 'b0', 'b1', 'b2', 'b3', 'b4', 'v0', 'v1'];
export const BOARD_SLOTS = ['b0', 'b1', 'b2', 'b3', 'b4'];

export const state = {
  slots: Object.fromEntries(SLOT_ORDER.map((k) => [k, null])),
  active: 'h0',
  range: null, // result of topPercentRange, once the preflop ranking exists
  ranking: null, // Float64Array(169) of heads-up equity, used to build ranges
};

export const $ = (id) => document.getElementById(id);
export const hero = () => [state.slots.h0, state.slots.h1].filter((c) => c !== null);
export const board = () => BOARD_SLOTS.map((k) => state.slots[k]).filter((c) => c !== null);
export const villain = () => [state.slots.v0, state.slots.v1].filter((c) => c !== null);
export const usedCards = () => new Set(SLOT_ORDER.map((k) => state.slots[k]).filter((c) => c !== null));
export const villainMode = () => $('vMode').value; // 'rand' | 'range' | 'exact'

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
export const notify = () => listeners.forEach((fn) => fn());
