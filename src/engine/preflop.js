import { evaluate } from './evaluator.js';
import { HAND_CLASSES } from './ranges.js';

/**
 * Equity of one starting-hand class against `opp` random hands.
 * All combos of a class are equivalent against random hands, so one is enough.
 */
export function classEquity(classIndex, opp, sims, rnd = Math.random) {
  const [a, b] = HAND_CLASSES[classIndex].combos[0];
  const A = new Int8Array(7), VH = new Int8Array(opp * 2), st = new Int32Array(52);
  let eq = 0;
  for (let k = 1; k <= sims; k++) {
    st[a] = st[b] = k;
    const draw = () => { let c; do c = (rnd() * 52) | 0; while (st[c] === k); st[c] = k; return c; };
    for (let i = 2; i < 7; i++) A[i] = draw();
    for (let j = 0; j < opp * 2; j++) VH[j] = draw();
    A[0] = a; A[1] = b;
    const hs = evaluate(A, 7);
    let best = 0, ties = 0;
    for (let p = 0; p < opp; p++) {
      A[0] = VH[p * 2]; A[1] = VH[p * 2 + 1];
      const x = evaluate(A, 7);
      if (x > best) { best = x; ties = x === hs ? 1 : 0; } else if (x === best && x === hs) ties++;
    }
    if (hs > best) eq++; else if (hs === best) eq += 1 / (ties + 1);
  }
  return eq / sims;
}
