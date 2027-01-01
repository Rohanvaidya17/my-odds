import { evaluate } from './evaluator.js';

/**
 * Monte Carlo equity for Texas Hold'em.
 *
 * Returns a runner you call in chunks (so a UI can stay responsive):
 *   const run = createEquityRun({...}); run.step(5000); run.result();
 *
 * @param {object} o
 * @param {number[]} o.hero          two cards
 * @param {number[]} [o.board]       0, 3, 4 or 5 cards
 * @param {number}   [o.opponents=1] 1..9
 * @param {'random'|'exact'|'range'} [o.villainMode='random'] how opponent 1 is dealt
 * @param {number[]} [o.villainCards] two cards when villainMode is 'exact'
 * @param {Int8Array} [o.rangeCombos] flat combo list when villainMode is 'range'
 * @param {boolean} [o.rangeAll=false] deal every opponent from the range, not just opponent 1
 * @param {(Int8Array|null)[]} [o.seatRanges] one range per opponent (null = any two cards);
 *        overrides villainMode, so each player can have their own tendencies
 * @param {() => number} [o.random=Math.random]
 */
export function createEquityRun(o) {
  const hero = o.hero, board = o.board || [], opp = o.opponents || 1;
  const mode = o.villainMode || 'random', rnd = o.random || Math.random;
  if (hero.length !== 2) throw new Error('Hero needs two cards');
  if (![0, 3, 4, 5].includes(board.length)) throw new Error('Board needs 0, 3, 4 or 5 cards');
  if (mode === 'exact' && (!o.villainCards || o.villainCards.length !== 2)) throw new Error('Exact villain needs two cards');
  if (mode === 'range' && !o.seatRanges && !(o.rangeCombos && o.rangeCombos.length)) throw new Error('Range is empty');

  const dead = new Uint8Array(52);
  for (const c of [...hero, ...board]) dead[c] = 1;
  if (mode === 'exact') for (const c of o.villainCards) dead[c] = 1;

  const stamp = new Int32Array(52);
  const A = new Int8Array(7);
  const VH = new Int8Array(opp * 2);
  const need = 5 - board.length;
  // Per-seat plan: a range to sample from (Int8Array), or null for any two cards.
  const seatRange = o.seatRanges
    ? Array.from({ length: opp }, (_, p) => (o.seatRanges[p] && o.seatRanges[p].length ? o.seatRanges[p] : null))
    : Array.from({ length: opp }, (_, p) => (mode === 'range' && (p === 0 || o.rangeAll) ? o.rangeCombos : null));
  const exactSeat = !o.seatRanges && mode === 'exact';
  const free = (c, k) => !dead[c] && stamp[c] !== k;
  const draw = (k) => { let c; do c = (rnd() * 52) | 0; while (!free(c, k)); stamp[c] = k; return c; };

  const s = { dealt: 0, win: 0, tie: 0, equity: 0, skipped: 0, widened: 0, categories: new Float64Array(9) };
  let k = 0;

  function step(n) {
    for (let i = 0; i < n; i++) {
      k++;
      // Range seats are dealt first so card removal is handled correctly.
      // If a player's range has no hand left that fits the cards already out
      // (likely when many players share a tight range), they get a random hand
      // instead, so no deal is thrown away.
      for (let p = 0; p < opp; p++) {
        const RG = seatRange[p];
        if (!RG) continue;
        let got = false;
        for (let t = 0; t < 40; t++) {
          const r = ((rnd() * (RG.length / 2)) | 0) * 2, a = RG[r], b = RG[r + 1];
          if (free(a, k) && free(b, k)) { stamp[a] = stamp[b] = k; VH[p * 2] = a; VH[p * 2 + 1] = b; got = true; break; }
        }
        if (!got) { VH[p * 2] = draw(k); VH[p * 2 + 1] = draw(k); s.widened++; }
      }
      if (exactSeat) { VH[0] = o.villainCards[0]; VH[1] = o.villainCards[1]; }

      for (let j = 0; j < board.length; j++) A[2 + j] = board[j];
      for (let j = 0; j < need; j++) A[2 + board.length + j] = draw(k);
      for (let p = exactSeat ? 1 : 0; p < opp; p++) {
        if (seatRange[p]) continue;
        VH[p * 2] = draw(k); VH[p * 2 + 1] = draw(k);
      }

      A[0] = hero[0]; A[1] = hero[1];
      const hs = evaluate(A, 7);
      let best = 0, ties = 0;
      for (let p = 0; p < opp; p++) {
        A[0] = VH[p * 2]; A[1] = VH[p * 2 + 1];
        const v = evaluate(A, 7);
        if (v > best) { best = v; ties = v === hs ? 1 : 0; } else if (v === best && v === hs) ties++;
      }
      if (hs > best) { s.win++; s.equity += 1; } else if (hs === best) { s.tie++; s.equity += 1 / (ties + 1); }
      s.categories[hs >> 20]++;
      s.dealt++;
    }
    return result();
  }

  function result() {
    const n = s.dealt || 1;
    return {
      dealt: s.dealt, skipped: s.skipped, widened: s.widened,
      equity: s.equity / n, win: s.win / n, tie: s.tie / n, lose: 1 - (s.win + s.tie) / n,
      categories: Array.from(s.categories, (x) => x / n),
    };
  }

  return { step, result };
}

/** Convenience: run all at once (used by tests and Node scripts). */
export const equity = (o, sims = 20000) => createEquityRun(o).step(sims);
