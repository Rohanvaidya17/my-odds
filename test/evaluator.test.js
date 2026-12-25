import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, parseCards, CATEGORIES } from '../src/engine/index.js';

const score = (s) => evaluate(parseCards(s));
const cat = (s) => CATEGORIES[score(s) >> 20];

test('recognises every category', () => {
  assert.equal(cat('As Ks Qs Js Ts 2d 3c'), 'Straight flush');
  assert.equal(cat('9c 9d 9h 9s Kd 2c 3h'), 'Four of a kind');
  assert.equal(cat('As Ad Ac Kh Ks 2d 3c'), 'Full house');
  assert.equal(cat('2h 7h 9h Jh Kh As Ad'), 'Flush');
  assert.equal(cat('As 2d 3c 4h 5s 9d Kc'), 'Straight'); // wheel
  assert.equal(cat('7s 7d 7c Ah 3s 9d 2c'), 'Three of a kind');
  assert.equal(cat('As Ad Kc Kh 4s 9d 2c'), 'Two pair');
  assert.equal(cat('As Ad Kc Qh 4s 9d 2c'), 'Pair');
  assert.equal(cat('As Jd 9c 7h 4s 3d 2c'), 'High card');
});

test('breaks ties correctly', () => {
  assert.ok(score('As Kd Ah 7c 5s 3d 2c') > score('Ac Qd Ah 7c 5s 3d 2c'), 'kicker');
  assert.ok(score('6s 2d 3c 4h 5s 9d Kc') > score('As 2d 3c 4h 5s 9d Kc'), '6-high straight beats wheel');
  assert.equal(score('As Ad Kc Kh Qs Qd 3c'), score('As Ad Kc Kh Js Jd Qc'), 'a third pair only counts as a kicker');
  assert.equal(score('As Ad Kc Kh Qs Qd 3c'), score('As Ad Kc Kh Qs 2d 3c'), 'best five cards only');
  assert.ok(score('Ks Kd Kc 2h 2s') > score('Qs Qd Qc Ah As'), 'full house compares trips first');
});

test('works with 5 and 6 cards', () => {
  assert.equal(cat('As Ks Qs Js Ts'), 'Straight flush');
  assert.equal(cat('As Ad Kc Kh 4s 9d'), 'Two pair');
});
