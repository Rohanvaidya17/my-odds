// Ranks the 169 starting hands once (heads-up + four-way simulation), then
// builds "top X%" ranges for opponents and the seat charts from it.

import { classEquity, playability, topPercentRange } from '../engine/index.js';
import { local, emit } from './app.js';

const KEY = 'rank.v2';
let score = null;
const cache = {};

export const getScore = () => score;

export function rangeFor(pct) {
  if (pct >= 100 || !score) return null;
  return (cache[pct] ||= topPercentRange(score, pct));
}

export function buildRanking() {
  const saved = local.get(KEY, null);
  if (Array.isArray(saved) && saved.length === 169) {
    score = Float64Array.from(saved);
    emit('ranking');
    return;
  }
  const hu = new Float64Array(169), mw = new Float64Array(169);
  let i = 0;
  const step = () => {
    const t = performance.now();
    while (i < 338 && performance.now() - t < 25) {
      if (i < 169) hu[i] = classEquity(i, 1, 1200);
      else mw[i - 169] = classEquity(i - 169, 3, 600);
      i++;
    }
    emit('rankProgress', i / 338);
    if (i < 338) return setTimeout(step, 0);
    score = playability(hu, mw);
    local.set(KEY, Array.from(score, (x) => +x.toFixed(5)));
    emit('ranking');
  };
  step();
}
