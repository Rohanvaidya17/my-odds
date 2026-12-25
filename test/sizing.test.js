import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardTexture, betPlan, openSize, raiseSize, parseCards, sizingSpot, HAND_CLASSES, classEquity, playability } from '../src/engine/index.js';

test('board texture', () => {
  const dry = boardTexture(parseCards('Kc 7d 2h'));
  assert.equal(dry.wet, false); assert.equal(dry.label, 'dry');
  const wet = boardTexture(parseCards('9h 8h 7c'));
  assert.equal(wet.wet, true); assert.ok(wet.straightPossible && wet.flushDraw);
  assert.equal(boardTexture(parseCards('Ah 9h 4h')).flushPossible, true);
  assert.equal(boardTexture(parseCards('Ks Kd 4c')).paired, true);
  assert.equal(boardTexture(parseCards('Ac 2d 3h')).straightPossible, true, 'wheel counts');
});

test('value bets are bigger on wet boards', () => {
  const wet = betPlan({ equity: 0.8, ahead: 0.85, pot: 100, opponents: 1, board: parseCards('9h 8h 7c') });
  const dry = betPlan({ equity: 0.8, ahead: 0.85, pot: 100, opponents: 1, board: parseCards('Kc 7d 2h') });
  assert.equal(wet.action, 'Bet'); assert.equal(dry.action, 'Bet');
  assert.ok(wet.frac > dry.frac, `wet ${wet.frac} vs dry ${dry.frac}`);
  assert.equal(wet.amount, 75);
});

test('medium hands check, strong draws semi-bluff', () => {
  assert.equal(betPlan({ equity: 0.45, ahead: 0.5, pot: 60, opponents: 1, board: parseCards('Kc 7d 2h') }).action, 'Check');
  const draw = betPlan({ equity: 0.38, ahead: 0.25, pot: 60, opponents: 1, board: parseCards('9h 8h 2c'), outs: 9 });
  assert.equal(draw.action, 'Bet'); assert.equal(draw.kind, 'semi-bluff');
  const multi = betPlan({ equity: 0.38, ahead: 0.25, pot: 60, opponents: 3, board: parseCards('9h 8h 2c'), outs: 9 });
  assert.equal(multi.action, 'Check', 'no semi-bluff into three players');
});

test('preflop and raise sizes', () => {
  assert.equal(openSize().bb, 3);
  assert.equal(openSize({ limpers: 2 }).bb, 5);
  assert.equal(openSize({ raised: true, raiseTo: 3, inPosition: false }).bb, 12);
  assert.equal(raiseSize(20, true).amount, 70);
});

test('sizing spots are graded consistently', () => {
  const hu = HAND_CLASSES.map((_, i) => classEquity(i, 1, 150));
  const mw = HAND_CLASSES.map((_, i) => classEquity(i, 3, 150));
  const score = playability(hu, mw);
  for (let i = 0; i < 10; i++) {
    const s = sizingSpot(score, Math.random, 1500);
    assert.ok(s.options.includes(s.answer));
    assert.ok(s.accept.includes(s.answer));
    assert.equal(new Set([...s.hero, ...s.board]).size, 2 + s.board.length);
  }
});
