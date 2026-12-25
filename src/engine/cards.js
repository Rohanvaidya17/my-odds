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

/* ---------- plain-English names (for casual players) ---------- */
const WORD = { A: 'Ace', K: 'King', Q: 'Queen', J: 'Jack', T: '10' };
const word = (r) => WORD[r] || r;
const plural = (r) => (r === '6' ? '6es' : (WORD[r] || r) + 's');

/** 'AKs' → 'Ace-King (same suit)', 'K7o' → 'King-7 (mixed suits)', '77' → 'Pair of 7s' */
export function plainHand(name) {
  if (name.length === 2 && name[0] === name[1]) return `Pair of ${plural(name[0])}`;
  const base = `${word(name[0])}-${word(name[1])}`;
  return name[2] === 's' ? `${base} (same suit)` : name[2] === 'o' ? `${base} (mixed suits)` : base;
}

/** Short form without the suit note: 'K8s' → 'King-8', '88' → 'Pair of 8s' */
export function plainHandShort(name) {
  if (name.length >= 2 && name[0] === name[1]) return `Pair of ${plural(name[0])}`;
  return `${word(name[0])}-${word(name[1])}`;
}
