import { test } from 'node:test';
import assert from 'node:assert/strict';
import { potOdds, betMath, countOuts, parseCards } from '../src/engine/index.js';

test('pot-sized bet needs 33% equity', () => {
  // Pot was 100, they bet 100: pot is now 200 and it costs 100 to call.
  const r = potOdds(200, 100, 0.35);
  assert.equal(r.needed.toFixed(4), '0.3333');
  assert.equal(r.profitable, true);
  assert.ok(Math.abs(r.ev - 5) < 1e-9);
});

test('bet math', () => {
  const m = betMath(100, 50);
  assert.equal(m.bluffMustWork.toFixed(4), '0.3333');
  assert.equal(m.callerNeeds.toFixed(2), '0.25');
});

test('nut flush draw on the flop has 9 flush outs', () => {
  const r = countOuts(parseCards('AhKh'), parseCards('7h 2h 9c'));
  assert.equal(r.groups.Flush.length, 9);
  assert.equal(r.groups.Pair.length, 6); // pairing the A or K counts too
  assert.equal(r.outs, 15);
  assert.equal(r.byRiver.toFixed(4), (1 - (32 * 31) / (47 * 46)).toFixed(4));
});

test('open-ended straight draw has 8 outs on the turn', () => {
  const r = countOuts(parseCards('9s8d'), parseCards('7c 6h 2s Kd'));
  assert.equal(r.groups.Straight.length, 8);
  assert.equal(r.outs, 14); // 8 straight + 6 that pair a hole card
  assert.equal(r.nextCard.toFixed(4), (14 / 46).toFixed(4));
});

test('true outs against an exact hand', () => {
  // Flush draw vs top pair: 9 hearts, but the K♥ is not needed to count separately here.
  const r = countOuts(parseCards('AhQh'), parseCards('Kh 7h 2c'), parseCards('KsJd'));
  assert.equal(r.aheadNow, false);
  assert.ok(r.outs >= 9);
});
