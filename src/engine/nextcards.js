// What could come next, worked out exactly by checking every possible card.
// Each hand is a fresh shuffle, so only the cards you can see this hand matter.

import { evaluate } from './evaluator.js';

const cat = (cards) => evaluate(cards) >> 20;

/** 4 distinct ranks inside a 5-rank window, without a made straight. */
function hasStraightDraw(cards) {
  const pos = new Set();
  for (const c of cards) { const r = c >> 2; pos.add(r + 1); if (r === 12) pos.add(0); }
  for (let lo = 0; lo <= 9; lo++) {
    let n = 0;
    for (let k = lo; k < lo + 5; k++) if (pos.has(k)) n++;
    if (n >= 4) return true;
  }
  return false;
}

function suitCounts(cards) {
  const s = [0, 0, 0, 0];
  for (const c of cards) s[c & 3]++;
  return s;
}

/**
 * Before the flop: how often each thing happens on the flop for your hand.
 * Counts all C(50,3) = 19,600 possible flops.
 */
export function flopOdds(hero) {
  const rest = [];
  for (let c = 0; c < 52; c++) if (c !== hero[0] && c !== hero[1]) rest.push(c);
  const pocketPair = hero[0] >> 2 === hero[1] >> 2;
  const suited = (hero[0] & 3) === (hero[1] & 3);
  const n = { total: 0, improve: 0, pairPlus: 0, twoPairPlus: 0, setPlus: 0, straight: 0, flush: 0, flushDraw: 0, straightDraw: 0, monster: 0 };
  const five = [hero[0], hero[1], 0, 0, 0];
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) for (let k = j + 1; k < rest.length; k++) {
    five[2] = rest[i]; five[3] = rest[j]; five[4] = rest[k];
    n.total++;
    const hc = cat(five);
    const bc = cat([rest[i], rest[j], rest[k]]);
    if (hc > bc) n.improve++;
    // Pair or better that uses one of your cards.
    const heroRanks = [hero[0] >> 2, hero[1] >> 2];
    const boardRanks = [rest[i] >> 2, rest[j] >> 2, rest[k] >> 2];
    const hitsHole = boardRanks.some((r) => heroRanks.includes(r));
    if (pocketPair || hitsHole || hc >= 4) n.pairPlus++;
    if (hc >= 2 && hc > bc && (hitsHole || pocketPair || hc >= 4)) n.twoPairPlus++;
    if (hc >= 3 && hc > bc) n.setPlus++;
    if (hc === 4 || hc === 8) n.straight++;
    if (hc === 5 || hc === 8) n.flush++;
    if (hc >= 6) n.monster++;
    if (hc < 5) {
      const sc = suitCounts(five);
      const s = Math.max(...sc);
      // Flush draw that uses at least one of your cards.
      if (s === 4) {
        const suit = sc.indexOf(4);
        if ((hero[0] & 3) === suit || (hero[1] & 3) === suit) n.flushDraw++;
      }
    }
    if (hc !== 4 && hc !== 8 && hasStraightDraw(five) && !hasStraightDraw([rest[i], rest[j], rest[k]])) n.straightDraw++;
  }
  const p = (x) => x / n.total;
  const rows = [];
  if (pocketPair) {
    rows.push({ label: 'Three of a kind or better', p: p(n.setPlus) });
  } else {
    rows.push({ label: 'A pair or better with your cards', p: p(n.pairPlus) });
    rows.push({ label: 'Two pair or better', p: p(n.twoPairPlus) });
    rows.push({ label: 'Three of a kind or better', p: p(n.setPlus) });
  }
  if (suited) rows.push({ label: 'Close to a flush (4 cards of your suit)', p: p(n.flushDraw) }, { label: 'A flush', p: p(n.flush) });
  rows.push({ label: 'Close to a straight (4 of the 5 cards)', p: p(n.straightDraw) }, { label: 'A straight', p: p(n.straight) });
  rows.push({ label: 'Full house or better', p: p(n.monster) });
  return { flops: n.total, pocketPair, suited, rows };
}

/**
 * After the flop or turn: what the next card does, over every unseen card.
 * @param {number[]} hero
 * @param {number[]} board 3 or 4 cards
 * @param {number[]} [dead] other cards you know are gone (e.g. a shown hand)
 */
export function nextCardOdds(hero, board, dead = []) {
  const known = new Set([...hero, ...board, ...dead]);
  const unseen = [];
  for (let c = 0; c < 52; c++) if (!known.has(c)) unseen.push(c);
  const now = evaluate([...hero, ...board]);
  const boardRanks = new Set(board.map((c) => c >> 2));
  const heroRanks = new Set(hero.map((c) => c >> 2));
  const bySuit = [0, 0, 0, 0];
  let improve = 0, pairsBoard = 0, overcard = 0, boardFlush = 0;
  const topBoard = Math.max(...board.map((c) => c >> 2));
  const sc = suitCounts(board);
  for (const c of unseen) {
    bySuit[c & 3]++;
    const after = evaluate([...hero, ...board, c]);
    const boardAfter = evaluate([...board, c]);
    if (after >> 20 > now >> 20 && after >> 20 > boardAfter >> 20) improve++;
    if (boardRanks.has(c >> 2)) pairsBoard++;
    if ((c >> 2) > topBoard && !heroRanks.has(c >> 2)) overcard++;
    if (sc[c & 3] + 1 >= 3 && sc[c & 3] < 3) boardFlush++;
  }
  const U = unseen.length, p = (x) => x / U;
  return {
    unseen: U,
    improve: p(improve),
    pairsBoard: p(pairsBoard),
    overcard: p(overcard),
    flushOnBoard: p(boardFlush), // three of a suit on board after the card (a flush becomes possible)
    bySuit: bySuit.map(p),
  };
}
