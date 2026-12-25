// The 169 starting hands ranked for play (heads-up + four-way equity),
// precomputed at build time by scripts/gen-ranking.mjs: no warm-up on the
// phone, and every phone gets exactly the same charts.

import { topPercentRange } from '../engine/index.js';
import { PLAYABILITY } from '../engine/ranking-data.js';
import { emit } from './app.js';

const score = Float64Array.from(PLAYABILITY);
const cache = {};

export const getScore = () => score;

export function rangeFor(pct) {
  if (pct >= 100) return null;
  return (cache[pct] ||= topPercentRange(score, pct));
}

/** Kept for the modules that wait for the ranking: it's ready at once. */
export function buildRanking() {
  setTimeout(() => emit('ranking'), 0);
}
