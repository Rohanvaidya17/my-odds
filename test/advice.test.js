import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advise, equity, parseCards, topPercentRange, HAND_CLASSES } from '../src/engine/index.js';

test('folds when the price is too high', () => {
  assert.equal(advise({ equity: 0.2, opponents: 1, pot: 200, toCall: 100 }).action, 'Fold');
});
test('calls a draw getting the right price', () => {
  // flush draw ≈ 35% vs a pot-sized bet needing 33%
  assert.equal(advise({ equity: 0.35, opponents: 1, pot: 200, toCall: 100 }).action, 'Call');
});
test('raises a big favourite', () => {
  const a = advise({ equity: 0.8, opponents: 1, pot: 150, toCall: 50 });
  assert.equal(a.action, 'Raise');
  assert.equal(a.size, 150);
});
test('checks or bets when nobody has bet', () => {
  assert.equal(advise({ equity: 0.45, opponents: 1, pot: 100, toCall: 0 }).action, 'Check');
  assert.equal(advise({ equity: 0.75, opponents: 1, pot: 100, toCall: 0 }).action, 'Bet');
});
test('fair share shrinks with more opponents', () => {
  assert.equal(advise({ equity: 0.4, opponents: 3, pot: 100, toCall: 0 }).action, 'Bet');
});

test('rangeAll deals every opponent from the range', () => {
  const strength = HAND_CLASSES.map((c) => (c.name === 'AA' ? 1 : 0));
  const rg = topPercentRange(strength, 0.1); // only AA: two opponents can't both hold it often
  const r = equity({ hero: parseCards('KsKh'), opponents: 1, villainMode: 'range', rangeCombos: rg.combos, rangeAll: true }, 20000);
  assert.ok(r.equity < 0.25);
});
