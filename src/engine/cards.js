// Card encoding: an integer 0..51 where rank = c >> 2 (0 = deuce .. 12 = ace)
// and suit = c & 3 (0 spades, 1 hearts, 2 diamonds, 3 clubs).

export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';
export const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'];

export const CATEGORIES = [
  'High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight',
  'Flush', 'Full house', 'Four of a kind', 'Straight flush',
];

export const rankOf = (c) => c >> 2;
export const suitOf = (c) => c & 3;
export const isRed = (c) => suitOf(c) === 1 || suitOf(c) === 2;

/** "As" -> 48 */
export function parseCard(str) {
  const r = RANKS.indexOf(str[0].toUpperCase());
  const s = SUITS.indexOf(str[1].toLowerCase());
  if (r < 0 || s < 0) throw new Error(`Bad card: ${str}`);
  return r * 4 + s;
}

/** 48 -> "As" */
export const cardName = (c) => RANKS[rankOf(c)] + SUITS[suitOf(c)];

/** "As Kh" or "AsKh" -> [48, 45] */
export function parseCards(str) {
  const clean = str.replace(/\s+/g, '');
  const out = [];
  for (let i = 0; i < clean.length; i += 2) out.push(parseCard(clean.slice(i, i + 2)));
  return out;
}
