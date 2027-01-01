import { HAND_CLASSES, topPercentRange } from './ranges.js';

/**
 * Seats in the order they act before the flop, with how wide to open-raise
 * when everyone before you has folded. The percentages are common starting
 * points (tighter early, wider late), not solver output.
 */
export const TABLES = {
  // name: plain words for casual players; short: label for small buttons.
  9: [
    { id: 'UTG', name: 'First to act', short: '1st to act', open: 10 },
    { id: 'UTG1', name: 'Second to act', short: '2nd', open: 12 },
    { id: 'MP', name: 'Third to act', short: '3rd', open: 14 },
    { id: 'LJ', name: 'Middle of the table', short: 'Middle', open: 17 },
    { id: 'HJ', name: 'Two seats right of the dealer', short: '2 before dealer', open: 21 },
    { id: 'CO', name: 'Just right of the dealer', short: 'Before dealer', open: 27 },
    { id: 'BTN', name: 'Dealer (acts last)', short: 'Dealer', open: 42 },
    { id: 'SB', name: 'Small blind', short: 'Small blind', open: 36 },
  ],
  // 11 to 20 players: far more people left to act behind you, so every seat
  // plays tighter than at a normal table.
  20: [
    { id: 'UTG', name: 'First to act', short: '1st to act', open: 6 },
    { id: 'UTG1', name: 'Early seats', short: 'Early', open: 7 },
    { id: 'MP', name: 'Middle of the table', short: 'Middle', open: 9 },
    { id: 'LJ', name: 'A few seats before the dealer', short: 'Few before dealer', open: 12 },
    { id: 'HJ', name: 'Two seats right of the dealer', short: '2 before dealer', open: 16 },
    { id: 'CO', name: 'Just right of the dealer', short: 'Before dealer', open: 21 },
    { id: 'BTN', name: 'Dealer (acts last)', short: 'Dealer', open: 30 },
    { id: 'SB', name: 'Small blind', short: 'Small blind', open: 25 },
  ],
  6: [
    { id: 'LJ', name: 'First to act', short: '1st to act', open: 17 },
    { id: 'HJ', name: 'Second to act', short: '2nd', open: 21 },
    { id: 'CO', name: 'Just right of the dealer', short: 'Before dealer', open: 27 },
    { id: 'BTN', name: 'Dealer (acts last)', short: 'Dealer', open: 42 },
    { id: 'SB', name: 'Small blind', short: 'Small blind', open: 36 },
  ],
};

/** Facing a raise: re-raise the very top, call the next band, fold the rest. */
export const VS_RAISE = { threeBet: 4, call: 11 };

/**
 * Rank the 169 hands for preflop play by blending heads-up and multiway
 * equity. Heads-up alone overrates big offsuit cards; multiway rewards suited
 * and connected hands that make strong hands, which is closer to how they
 * actually play.
 * @param {ArrayLike<number>} eqHU  equity vs 1 random hand, per class
 * @param {ArrayLike<number>} eqMW  equity vs 3 random hands, per class
 * @returns {Float64Array} higher = play it more often
 */
export function playability(eqHU, eqMW) {
  const rank = (eq) => {
    const order = HAND_CLASSES.map((_, i) => i).sort((a, b) => eq[a] - eq[b]);
    const r = new Float64Array(169);
    order.forEach((i, pos) => (r[i] = pos / 168));
    return r;
  };
  const a = rank(eqHU), b = rank(eqMW);
  const score = Float64Array.from(a, (x, i) => (x + b[i]) / 2);
  return smoothKickers(score);
}

/**
 * Simulation noise can rank A7s above A8s. A hand is never better than the
 * same hand with a higher second card, nor a pair better than a higher pair,
 * so clamp scores to respect that order.
 */
function smoothKickers(score) {
  const at = (hi, lo, suited) => {
    const i = 12 - hi, j = 12 - lo;
    return hi === lo ? i * 13 + i : suited ? i * 13 + j : j * 13 + i;
  };
  for (let r = 11; r >= 0; r--) score[at(r, r)] = Math.min(score[at(r, r)], score[at(r + 1, r + 1)]);
  for (let hi = 12; hi >= 1; hi--) {
    for (const suited of [true, false]) {
      for (let lo = hi - 2; lo >= 0; lo--) {
        const k = at(hi, lo, suited), better = at(hi, lo + 1, suited);
        score[k] = Math.min(score[k], score[better]);
      }
    }
  }
  return score;
}

/** Action for each hand class from a seat: 'raise' | 'fold'. */
export function openChart(score, openPct) {
  const { classes } = topPercentRange(score, openPct);
  return HAND_CLASSES.map((_, i) => (classes.has(i) ? 'raise' : 'fold'));
}

/** Action for each hand class facing a raise: '3bet' | 'call' | 'fold'. */
export function vsRaiseChart(score) {
  const top = topPercentRange(score, VS_RAISE.threeBet).classes;
  const mid = topPercentRange(score, VS_RAISE.call).classes;
  return HAND_CLASSES.map((_, i) => (top.has(i) ? '3bet' : mid.has(i) ? 'call' : 'fold'));
}

/** Index of a hand class for two specific cards. */
export function classIndexOf(a, b) {
  const ra = a >> 2, rb = b >> 2, hi = Math.max(ra, rb), lo = Math.min(ra, rb);
  const suited = (a & 3) === (b & 3);
  const i = 12 - hi, j = 12 - lo;
  if (hi === lo) return i * 13 + i;
  return suited ? i * 13 + j : j * 13 + i;
}
