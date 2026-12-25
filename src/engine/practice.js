import { HAND_CLASSES, topPercentRange } from './ranges.js';
import { TABLES, VS_RAISE, openChart, vsRaiseChart } from './positions.js';
import { createEquityRun } from './equity.js';
import { advise } from './advice.js';
import { rangeBreakdown } from './breakdown.js';
import { evaluate } from './evaluator.js';
import { CATEGORIES } from './cards.js';
import { betPlan } from './sizing.js';
import { countOuts } from './odds.js';

/**
 * Practice spots for home cash games, graded with the same maths the app uses:
 * the seat charts before the flop, equity against a realistic range and pot
 * odds after it.
 */

const pick = (arr, rnd) => arr[(rnd() * arr.length) | 0];

const WHERE = {
  UTG: 'under the gun', UTG1: 'in UTG+1', MP: 'in middle position', LJ: 'in the lojack',
  HJ: 'in the hijack', CO: 'in the cutoff', BTN: 'on the button', SB: 'in the small blind', BB: 'in the big blind',
};
const MADE = {
  'High card': 'no pair yet', Pair: 'a pair', 'Two pair': 'two pair', 'Three of a kind': 'three of a kind',
  Straight: 'a straight', Flush: 'a flush', 'Full house': 'a full house', 'Four of a kind': 'four of a kind', 'Straight flush': 'a straight flush',
};
export const PLURAL = {
  'High card': 'better high cards', Pair: 'better pairs', 'Two pair': 'two pairs', 'Three of a kind': 'trips and sets',
  Straight: 'straights', Flush: 'flushes', 'Full house': 'full houses', 'Four of a kind': 'quads', 'Straight flush': 'straight flushes',
};
const pct = (x) => Math.round(x * 100) + '%';

export const VILLAINS = [
  { id: 'loose', label: 'a loose player', pct: 60 },
  { id: 'normal', label: 'a normal player', pct: 40 },
  { id: 'tight', label: 'a tight player', pct: 20 },
];

function dealFree(used, rnd) {
  let c;
  do c = (rnd() * 52) | 0; while (used.has(c));
  used.add(c);
  return c;
}

function comboFrom(classIndex, used, rnd) {
  const ok = HAND_CLASSES[classIndex].combos.filter(([a, b]) => !used.has(a) && !used.has(b));
  const [a, b] = pick(ok, rnd);
  used.add(a); used.add(b);
  return [a, b];
}

/** A preflop decision: your seat, your hand, and whether someone raised. */
export function preflopSpot(score, tableSize = 9, rnd = Math.random) {
  const raised = rnd() < 0.3;
  const seats = TABLES[tableSize];
  const seat = raised ? pick([...seats, { id: 'BB', name: 'Big blind' }], rnd) : pick(seats, rnd);
  const acts = raised ? vsRaiseChart(score) : openChart(score, seat.open);
  // Half the time, pick hands near the edge of the range: that's where people go wrong.
  const order = HAND_CLASSES.map((_, i) => i).sort((a, b) => score[b] - score[a]);
  let ci;
  if (rnd() < 0.5) {
    const edgePct = raised ? VS_RAISE.call : seat.open;
    const { classes } = topPercentRange(score, edgePct);
    const edge = classes.size;
    const lo = Math.max(0, edge - 12), hi = Math.min(168, edge + 12);
    ci = order[lo + ((rnd() * (hi - lo + 1)) | 0)];
  } else ci = (rnd() * 169) | 0;
  const hero = comboFrom(ci, new Set(), rnd);
  const correct = acts[ci]; // 'raise' | 'fold' | 'call' | '3bet'
  const options = raised ? ['Fold', 'Call', 'Re-raise'] : ['Fold', 'Call', 'Raise'];
  const answer = { raise: 'Raise', fold: 'Fold', call: 'Call', '3bet': 'Re-raise' }[correct];
  const name = HAND_CLASSES[ci].name;
  const where = WHERE[seat.id] || `in the ${seat.name}`;
  let why;
  if (raised) {
    why = correct === '3bet' ? `${name} is in the top ${VS_RAISE.threeBet}% of hands: re-raise for value.`
      : correct === 'call' ? `${name} is good enough to call a raise, but not strong enough to re-raise.`
      : `${name} is outside the top ${VS_RAISE.call}% you continue with against a raise. Folding saves chips.`;
  } else {
    why = correct === 'raise' ? `${name} is in the ${seat.open}% of hands to open ${where}. Raise to about 2.5–3 big blinds.`
      : `${name} is outside the ${seat.open}% of hands to open ${where}. Fold it.`;
    why += ' Calling (limping) is rarely right when everyone has folded: raise or fold.';
  }
  return {
    type: 'preflop', hero, board: [], seat: seat.id, seatName: seat.name, raised,
    prompt: raised ? `Someone raises. You're ${where}.` : `Everyone folds to you. You're ${where}.`,
    options, accept: [answer], answer, why,
  };
}

/** A decision after the flop: facing a bet with a realistic range. */
export function postflopSpot(score, rnd = Math.random, sims = 6000) {
  const villain = pick(VILLAINS, rnd);
  const heroRange = topPercentRange(score, 40);
  const vRange = topPercentRange(score, villain.pct);
  const used = new Set();
  const r = ((rnd() * (heroRange.combos.length / 2)) | 0) * 2;
  const hero = [heroRange.combos[r], heroRange.combos[r + 1]];
  hero.forEach((c) => used.add(c));
  const street = rnd() < 0.6 ? 3 : 4;
  const board = Array.from({ length: street }, () => dealFree(used, rnd));
  const potBefore = pick([20, 30, 40, 60, 80, 100, 150], rnd);
  const frac = pick([0.33, 0.5, 0.75, 1], rnd);
  const bet = Math.max(1, Math.round(potBefore * frac));
  const pot = potBefore + bet;

  const run = createEquityRun({ hero, board, opponents: 1, seatRanges: [vRange.combos], random: rnd });
  const eq = run.step(sims).equity;
  const a = advise({ equity: eq, opponents: 1, pot, toCall: bet });
  // Spots within 4 points of a line are genuinely close: both answers count.
  const accept = [a.action];
  if (Math.abs(eq - a.needed) < 0.04) accept.push(a.action === 'Fold' ? 'Call' : 'Fold');
  if (Math.abs(eq - a.strong) < 0.04) accept.push(a.action === 'Raise' ? 'Call' : 'Raise');
  const bd = rangeBreakdown(hero, board, vRange.combos);
  const made = MADE[CATEGORIES[evaluate([...hero, ...board]) >> 20]];
  const common = [...bd.beatenBy].sort((x, y) => y.combos - x.combos).slice(0, 2).map((g) => PLURAL[g.category]);
  const fracLabel = { 0.33: 'a third of the pot', 0.5: 'half the pot', 0.75: 'three-quarters of the pot', 1: 'the pot' }[frac];
  const why = `You have ${made} and win ${pct(eq)} of the time against ${villain.label}'s hands. ` +
    `Calling ${bet} into ${pot} needs ${pct(a.needed)}. ${a.why}` +
    (bd.beatenBy.length ? ` Right now ${pct(bd.behind)} of their range is ahead of you, mostly ${common.join(' and ')}.` : ' Nothing in their range is ahead of you right now.');
  return {
    type: 'postflop', hero, board, villain: villain.id,
    prompt: `${villain.label[0].toUpperCase() + villain.label.slice(1)} bets ${bet} (${fracLabel}). The pot is now ${pot}.`,
    options: ['Fold', 'Call', 'Raise'], accept: [...new Set(accept)], answer: a.action,
    close: accept.length > 1, equity: eq, needed: a.needed, why,
  };
}

const SIZE_OPT = { 0.33: 'Bet ⅓', 0.5: 'Bet ½', 0.75: 'Bet ¾' };
const SIZE_ORDER = ['Bet ⅓', 'Bet ½', 'Bet ¾'];

/** Nobody has bet: check, or bet how much? */
export function sizingSpot(score, rnd = Math.random, sims = 6000) {
  const villain = pick(VILLAINS, rnd);
  const opponents = rnd() < 0.8 ? 1 : 2;
  const heroRange = topPercentRange(score, 40);
  const vRange = topPercentRange(score, villain.pct);
  const used = new Set();
  const r = ((rnd() * (heroRange.combos.length / 2)) | 0) * 2;
  const hero = [heroRange.combos[r], heroRange.combos[r + 1]];
  hero.forEach((c) => used.add(c));
  const street = pick([3, 3, 4, 5], rnd);
  const board = Array.from({ length: street }, () => dealFree(used, rnd));
  const pot = pick([20, 30, 40, 60, 80, 100], rnd);
  const run = createEquityRun({ hero, board, opponents, seatRanges: Array(opponents).fill(vRange.combos), random: rnd });
  const equity = run.step(sims).equity;
  const bd = rangeBreakdown(hero, board, vRange.combos);
  const outs = street < 5 ? countOuts(hero, board).outs : 0;
  const plan = betPlan({ equity, ahead: bd.ahead, pot, opponents, board, outs });
  const answer = plan.action === 'Check' ? 'Check' : SIZE_OPT[plan.frac] || 'Bet ½';
  const accept = [answer];
  if (answer !== 'Check') {
    const i = SIZE_ORDER.indexOf(answer);
    if (plan.kind !== 'thin value') { if (i > 0) accept.push(SIZE_ORDER[i - 1]); if (i < 2) accept.push(SIZE_ORDER[i + 1]); }
  } else if (plan.kind === 'pot control' && bd.ahead >= 0.55 && opponents === 1) accept.push('Bet ⅓');
  if (plan.kind === 'thin value') accept.push('Check');
  const made = MADE[CATEGORIES[evaluate([...hero, ...board]) >> 20]];
  const streetName = { 3: 'the flop', 4: 'the turn', 5: 'the river' }[street];
  const who = opponents === 1 ? villain.label : `${villain.label} and one more player`;
  return {
    type: 'sizing', hero, board, villain: villain.id, opponents,
    prompt: `On ${streetName}, ${who} checked to you. The pot is ${pot}.`,
    options: ['Check', ...SIZE_ORDER], accept: [...new Set(accept)], answer,
    close: accept.length > 1, equity, ahead: bd.ahead, plan,
    why: `You have ${made}. ${plan.why}`,
  };
}

export function makeSpot(score, { tableSize = 9, rnd = Math.random } = {}) {
  const x = rnd();
  return x < 0.35 ? preflopSpot(score, tableSize, rnd) : x < 0.7 ? postflopSpot(score, rnd) : sizingSpot(score, rnd);
}
