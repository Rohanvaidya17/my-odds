import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rangeBreakdown, ALL_COMBOS, parseCards, HAND_CLASSES, classEquity, playability,
  preflopSpot, postflopSpot, topPercentRange,
} from '../src/engine/index.js';

// Seeded random so spot tests are repeatable.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

test('ALL_COMBOS has 1326 combos', () => assert.equal(ALL_COMBOS.length / 2, 1326));

test('nut hand is beaten by nothing', () => {
  const r = rangeBreakdown(parseCards('AsKs'), parseCards('Qs Js Ts 2d'));
  assert.equal(r.behind, 0);
  assert.equal(r.beatenBy.length, 0);
});

test('top pair is beaten by sets and two pair', () => {
  const r = rangeBreakdown(parseCards('AsKh'), parseCards('Kc 8h 2d'));
  const cats = r.beatenBy.map((g) => g.category);
  assert.ok(cats.includes('Three of a kind'));
  assert.ok(cats.includes('Two pair'));
  const sets = r.beatenBy.find((g) => g.category === 'Three of a kind');
  for (const h of ['KK', '88', '22']) assert.ok(sets.hands.includes(h), h);
  // KK: 1 combo left (we hold Kh, board has Kc); 88: 3; 22: 3
  assert.equal(sets.combos, 7);
  assert.ok(r.ahead > 0.85, `ahead ${r.ahead}`);
});

test('a tight range beats you more often', () => {
  const hu = HAND_CLASSES.map((_, i) => classEquity(i, 1, 200));
  const mw = HAND_CLASSES.map((_, i) => classEquity(i, 3, 200));
  const score = playability(hu, mw);
  const hero = parseCards('Ts9s'), board = parseCards('Td 6c 2h');
  const loose = rangeBreakdown(hero, board, topPercentRange(score, 60).combos);
  const tight = rangeBreakdown(hero, board, topPercentRange(score, 10).combos);
  assert.ok(tight.behind > loose.behind, `tight ${tight.behind} vs loose ${loose.behind}`);
});

test('practice spots are well-formed and graded consistently', () => {
  const hu = HAND_CLASSES.map((_, i) => classEquity(i, 1, 200));
  const mw = HAND_CLASSES.map((_, i) => classEquity(i, 3, 200));
  const score = playability(hu, mw);
  const r = rng(7);
  for (let i = 0; i < 30; i++) {
    const p = preflopSpot(score, i % 2 ? 6 : 9, r);
    assert.equal(p.hero.length, 2);
    assert.ok(p.options.includes(p.answer), p.answer);
    assert.ok(p.why.length > 20);
  }
  for (let i = 0; i < 8; i++) {
    const s = postflopSpot(score, r, 2000);
    assert.equal(new Set([...s.hero, ...s.board]).size, s.hero.length + s.board.length, 'no duplicate cards');
    assert.ok([3, 4].includes(s.board.length));
    assert.ok(s.accept.includes(s.answer));
    if (s.answer === 'Fold') assert.ok(s.equity < s.needed + 1e-9);
    if (s.answer === 'Call' || s.answer === 'Raise') assert.ok(s.equity >= s.needed - 1e-9);
  }
});
