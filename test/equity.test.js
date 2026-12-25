import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equity, parseCards, topPercentRange, HAND_CLASSES } from '../src/engine/index.js';

// Published exact values (e.g. from full enumeration) with a Monte Carlo tolerance.
const near = (got, want, tol, msg) => assert.ok(Math.abs(got - want) < tol, `${msg}: got ${got.toFixed(4)}, want ≈${want}`);

test('AA vs KK preflop ≈ 82%', () => {
  const r = equity({ hero: parseCards('AsAh'), villainMode: 'exact', villainCards: parseCards('KsKh') }, 100000);
  near(r.equity, 0.8236, 0.01, 'AA vs KK');
});

test('AKo vs random hand ≈ 65%', () => {
  const r = equity({ hero: parseCards('AsKh') }, 100000);
  near(r.equity, 0.653, 0.01, 'AKo vs random');
});

test('a made river hand is exact', () => {
  const r = equity({
    hero: parseCards('AsAd'), board: parseCards('Ac 7h 2s 9d Kc'),
    villainMode: 'exact', villainCards: parseCards('KsKh'),
  }, 500);
  assert.equal(r.equity, 1);
});

test('chopped board splits the pot', () => {
  const r = equity({
    hero: parseCards('2c3d'), board: parseCards('As Ks Qs Js Ts'),
    villainMode: 'exact', villainCards: parseCards('4h5h'),
  }, 500);
  assert.equal(r.equity, 0.5);
});

test('range mode deals only hands from the range', () => {
  const strength = HAND_CLASSES.map((c) => (c.name === 'AA' ? 1 : 0));
  const rg = topPercentRange(strength, 0.1); // just AA
  assert.equal(rg.comboCount, 6);
  const r = equity({ hero: parseCards('KsKh'), villainMode: 'range', rangeCombos: rg.combos }, 50000);
  near(r.equity, 0.18, 0.015, 'KK vs AA range');
});
