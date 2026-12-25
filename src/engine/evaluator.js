// Fast 5-, 6- or 7-card hand evaluator.
// Returns an integer score: higher is better. The category (0..8, see CATEGORIES)
// is score >> 20; the low 20 bits hold the ranks that break ties, 4 bits each.

const RC = new Int8Array(13); // count per rank
const SM = new Int32Array(4); // rank bitmask per suit
const SC = new Int8Array(4); // count per suit

/** Pack the n highest set bits of a rank mask into 4-bit slots. */
function topRanks(mask, n) {
  let v = 0, k = 0;
  for (let r = 12; r >= 0 && k < n; r--) if ((mask >> r) & 1) { v = (v << 4) | r; k++; }
  while (k < n) { v <<= 4; k++; }
  return v;
}

/** Highest rank of a straight in the mask, 3 for the wheel (A-5), or -1. */
function straightHigh(mask) {
  for (let h = 12; h >= 4; h--) {
    const s = 31 << (h - 4);
    if ((mask & s) === s) return h;
  }
  return (mask & 0x100f) === 0x100f ? 3 : -1;
}

export function evaluate(cards, n = cards.length) {
  RC.fill(0); SM.fill(0); SC.fill(0);
  let mask = 0;
  for (let i = 0; i < n; i++) {
    const c = cards[i], r = c >> 2, s = c & 3;
    RC[r]++; SM[s] |= 1 << r; SC[s]++; mask |= 1 << r;
  }

  // With at most 7 cards, a flush rules out quads and full houses,
  // so it can return straight away.
  for (let s = 0; s < 4; s++) {
    if (SC[s] >= 5) {
      const h = straightHigh(SM[s]);
      return h >= 0 ? (8 << 20) | h : (5 << 20) | topRanks(SM[s], 5);
    }
  }

  let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const c = RC[r];
    if (c === 4) quad = r;
    else if (c === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (c === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }

  if (quad >= 0) return (7 << 20) | (quad << 4) | topRanks(mask & ~(1 << quad), 1);
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return (6 << 20) | (t1 << 4) | Math.max(t2, p1);
  const sh = straightHigh(mask);
  if (sh >= 0) return (4 << 20) | sh;
  if (t1 >= 0) return (3 << 20) | (t1 << 8) | topRanks(mask & ~(1 << t1), 2);
  if (p2 >= 0) return (2 << 20) | (p1 << 8) | (p2 << 4) | topRanks(mask & ~(1 << p1) & ~(1 << p2), 1);
  if (p1 >= 0) return (1 << 20) | (p1 << 12) | topRanks(mask & ~(1 << p1), 3);
  return topRanks(mask, 5);
}

export const categoryOf = (score) => score >> 20;
