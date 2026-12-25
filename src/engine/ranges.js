import { RANKS } from './cards.js';

/**
 * The 169 starting-hand classes in chart order (row by row, A down to 2).
 * Pairs sit on the diagonal, suited hands above it, offsuit below.
 * Each class lists every concrete two-card combo.
 */
export const HAND_CLASSES = (() => {
  const out = [];
  for (let i = 0; i < 13; i++) {
    for (let j = 0; j < 13; j++) {
      const a = 12 - i, b = 12 - j;
      const combos = [];
      let name;
      if (i === j) {
        name = RANKS[a] + RANKS[a];
        for (let s = 0; s < 4; s++) for (let t = s + 1; t < 4; t++) combos.push([a * 4 + s, a * 4 + t]);
      } else if (i < j) {
        name = RANKS[a] + RANKS[b] + 's';
        for (let s = 0; s < 4; s++) combos.push([a * 4 + s, b * 4 + s]);
      } else {
        name = RANKS[b] + RANKS[a] + 'o';
        for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) if (s !== t) combos.push([b * 4 + s, a * 4 + t]);
      }
      out.push({ name, combos });
    }
  }
  return out;
})();

export const TOTAL_COMBOS = 1326;

/**
 * Build a "top X%" range from a strength ranking.
 * @param {ArrayLike<number>} strength one value per HAND_CLASSES entry (e.g. equity vs a random hand)
 * @param {number} percent 1..100
 * @returns {{classes:Set<number>, combos:Int8Array, comboCount:number}}
 *   combos is flat: [a0,b0,a1,b1,...]
 */
export function topPercentRange(strength, percent) {
  const order = HAND_CLASSES.map((_, i) => i).sort((x, y) => strength[y] - strength[x]);
  const target = (percent / 100) * TOTAL_COMBOS;
  const classes = new Set();
  const flat = [];
  let count = 0;
  for (const i of order) {
    if (count >= target) break;
    classes.add(i);
    for (const [a, b] of HAND_CLASSES[i].combos) flat.push(a, b);
    count += HAND_CLASSES[i].combos.length;
  }
  return { classes, combos: Int8Array.from(flat), comboCount: count };
}
