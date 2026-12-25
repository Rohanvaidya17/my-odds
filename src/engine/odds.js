import { evaluate } from './evaluator.js';
import { CATEGORIES } from './cards.js';

/**
 * Facing a bet.
 * @param {number} pot   pot including the opponent's bet
 * @param {number} call  amount you must put in
 * @param {number} eq    your equity 0..1
 */
export function potOdds(pot, call, eq) {
  if (call <= 0) return null;
  const needed = call / (pot + call);
  const ev = eq * (pot + call) - call;
  // Extra you'd need to win on later streets to make the call break even.
  const impliedNeeded = eq > 0 ? Math.max(0, call / eq - pot - call) : Infinity;
  return { ratio: pot / call, needed, ev, impliedNeeded, profitable: eq >= needed };
}

/** Your own bet of size `bet` into `pot`. */
export const betMath = (pot, bet) => ({
  bluffMustWork: bet / (pot + bet), // fold frequency a pure bluff needs
  callerNeeds: bet / (pot + 2 * bet), // equity the caller needs
});

/**
 * Count outs on the flop or turn.
 * With villainCards, an out takes you from behind/tied to ahead.
 * Otherwise an out improves your hand category beyond what the board alone makes.
 */
export function countOuts(hero, board, villainCards = null) {
  if (hero.length !== 2 || (board.length !== 3 && board.length !== 4)) return null;
  const known = new Set([...hero, ...board, ...(villainCards || [])]);
  const unseen = [];
  for (let c = 0; c < 52; c++) if (!known.has(c)) unseen.push(c);

  const cur = evaluate([...hero, ...board]);
  const curV = villainCards ? evaluate([...villainCards, ...board]) : 0;
  const groups = {};
  let outs = 0;

  for (const x of unseen) {
    const hs = evaluate([...hero, ...board, x]);
    let key = null;
    if (villainCards) {
      const vs = evaluate([...villainCards, ...board, x]);
      if (cur <= curV && hs > vs) key = CATEGORIES[hs >> 20];
    } else {
      const bs = evaluate([...board, x]);
      if (hs >> 20 > cur >> 20 && hs >> 20 > bs >> 20) key = CATEGORIES[hs >> 20];
    }
    if (key) { (groups[key] ||= []).push(x); outs++; }
  }

  const U = unseen.length;
  const nextCard = outs / U;
  const byRiver = board.length === 3 ? 1 - ((U - outs) * (U - outs - 1)) / (U * (U - 1)) : nextCard;
  return {
    outs, unseen: U, nextCard, byRiver,
    ruleOfThumb: Math.min(1, (outs * (board.length === 3 ? 4 : 2)) / 100),
    groups, aheadNow: villainCards ? cur > curV : null,
    currentCategory: CATEGORIES[cur >> 20],
  };
}
