import { RANKS, SUIT_SYMBOLS, rankOf, suitOf, isRed } from '../engine/cards.js';

export const cardFace = (c) =>
  `<b class="cd${isRed(c) ? ' red' : ''}">${RANKS[rankOf(c)] === 'T' ? '10' : RANKS[rankOf(c)]}<i>${SUIT_SYMBOLS[suitOf(c)]}</i></b>`;
