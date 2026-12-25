import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HAND_CLASSES, classEquity, playability, openChart, vsRaiseChart, classIndexOf, TABLES,
  equity, parseCards, topPercentRange,
} from '../src/engine/index.js';

const idx = (n) => HAND_CLASSES.findIndex((c) => c.name === n);

test('classIndexOf matches the chart', () => {
  const [As, Ks, Kh, Ah] = parseCards('AsKsKhAh');
  assert.equal(HAND_CLASSES[classIndexOf(As, Ks)].name, 'AKs');
  assert.equal(HAND_CLASSES[classIndexOf(Kh, As)].name, 'AKo');
  assert.equal(HAND_CLASSES[classIndexOf(Ah, As)].name, 'AA');
});

test('position charts widen from early to late seats', () => {
  const hu = HAND_CLASSES.map((_, i) => classEquity(i, 1, 300));
  const mw = HAND_CLASSES.map((_, i) => classEquity(i, 3, 300));
  const score = playability(hu, mw);
  const seats = TABLES[9];
  const counts = seats.map((s) => openChart(score, s.open).filter((a) => a === 'raise').length);
  assert.ok(counts[0] < counts[5] && counts[5] < counts[6], `UTG ${counts[0]}, CO ${counts[5]}, BTN ${counts[6]}`);
  const utg = openChart(score, seats[0].open);
  for (const n of ['AA', 'KK', 'QQ', 'AKs']) assert.equal(utg[idx(n)], 'raise', n);
  for (const n of ['72o', '83o']) assert.equal(openChart(score, 42)[idx(n)], 'fold', n);
  const vs = vsRaiseChart(score);
  assert.equal(vs[idx('AA')], '3bet');
  assert.equal(vs[idx('72o')], 'fold');
});

test('seatRanges gives each opponent their own range', () => {
  const only = (n) => topPercentRange(HAND_CLASSES.map((c) => (c.name === n ? 1 : 0)), 0.1).combos;
  // KK vs one player holding only AA and one random player
  const r = equity({ hero: parseCards('KsKh'), opponents: 2, seatRanges: [only('AA'), null] }, 30000);
  assert.ok(r.equity < 0.2, `got ${r.equity}`);
  const r2 = equity({ hero: parseCards('KsKh'), opponents: 2, seatRanges: [null, null] }, 30000);
  assert.ok(r2.equity > 0.6, `got ${r2.equity}`);
});
