import { evaluate } from './evaluator.js';
import { CATEGORIES } from './cards.js';
import { HAND_CLASSES } from './ranges.js';
import { classIndexOf } from './positions.js';

/** Every two-card combo, flat [a0,b0,a1,b1,...]: the range "any two cards". */
export const ALL_COMBOS = (() => {
  const out = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) out.push(a, b);
  return Int8Array.from(out);
})();

/**
 * How your hand compares RIGHT NOW with every hand in an opponent's range
 * (no future cards). Use it to see what beats you on this board.
 * @param {number[]} hero two cards
 * @param {number[]} board 3, 4 or 5 cards
 * @param {Int8Array} [combos] flat combo list; defaults to any two cards
 * @returns {{total:number, ahead:number, tie:number, behind:number,
 *            beatenBy:{category:string, hands:string[], combos:number}[]}}
 *          ahead/tie/behind are fractions of the opponent's possible combos.
 */
export function rangeBreakdown(hero, board, combos = ALL_COMBOS) {
  const dead = new Set([...hero, ...board]);
  const hs = evaluate([...hero, ...board]);
  const A = new Int8Array(2 + board.length);
  for (let i = 0; i < board.length; i++) A[2 + i] = board[i];
  let total = 0, ahead = 0, tie = 0;
  const groups = new Map(); // category -> Map(className -> combos)
  for (let i = 0; i < combos.length; i += 2) {
    const a = combos[i], b = combos[i + 1];
    if (dead.has(a) || dead.has(b)) continue;
    total++;
    A[0] = a; A[1] = b;
    const vs = evaluate(A);
    if (hs > vs) ahead++;
    else if (hs === vs) tie++;
    else {
      const cat = vs >> 20;
      if (!groups.has(cat)) groups.set(cat, new Map());
      const name = HAND_CLASSES[classIndexOf(a, b)].name;
      const g = groups.get(cat);
      g.set(name, (g.get(name) || 0) + 1);
    }
  }
  const beatenBy = [...groups.entries()]
    .sort((x, y) => y[0] - x[0])
    .map(([cat, g]) => ({
      category: CATEGORIES[cat],
      hands: [...g.entries()].sort((x, y) => y[1] - x[1]).map(([n]) => n),
      combos: [...g.values()].reduce((s, n) => s + n, 0),
    }));
  const n = total || 1;
  return { total, ahead: ahead / n, tie: tie / n, behind: (total - ahead - tie) / n, beatenBy };
}
