import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, startHand, act, legal, botAction, pot, BOT_STYLES,
  HAND_CLASSES, classEquity, playability, parseCards,
} from '../src/engine/index.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

const hu = HAND_CLASSES.map((_, i) => classEquity(i, 1, 150));
const mw = HAND_CLASSES.map((_, i) => classEquity(i, 3, 150));
const score = playability(hu, mw);
const styles = Object.keys(BOT_STYLES);

test('bots play 400 hands with chips conserved and every hand finishing', () => {
  const r = rng(42);
  const g = createGame({ players: Array.from({ length: 7 }, (_, i) => ({ name: 'B' + i, style: styles[i % styles.length], chips: 1000 })), rnd: r });
  const ctx = { score, sims: 60 };
  let total = 7000, showdowns = 0, allIns = 0;
  for (let h = 0; h < 400; h++) {
    for (const p of g.players) if (p.chips === 0) { p.chips = 1000; total += 1000; }
    assert.ok(startHand(g));
    let steps = 0;
    while (g.street !== 'done') {
      assert.ok(++steps < 300, 'hand did not finish');
      const i = g.toAct;
      assert.ok(i >= 0, `no one to act on ${g.street}`);
      assert.ok(act(g, i, botAction(g, i, ctx)), 'illegal bot action');
      if (g.players.some((p) => p.allIn)) allIns++;
    }
    const sum = g.players.reduce((s, p) => s + p.chips, 0);
    assert.equal(sum, total, `chips not conserved in hand ${h}`);
    assert.ok(g.players.every((p) => p.chips >= 0));
    if (g.result.showdown) { showdowns++; assert.equal(g.board.length, 5); }
  }
  assert.ok(showdowns > 20, `showdowns ${showdowns}`);
  assert.ok(allIns > 0, 'all-ins happened');
});

test('side pot: short all-in can only win the main pot', () => {
  // Rigged deck: player 0 (short) gets AA, player 1 KK, player 2 QQ; board blanks.
  const g = createGame({ players: [{ name: 'Short', chips: 100 }, { name: 'Mid', chips: 500 }, { name: 'Big', chips: 1000 }], sb: 5, bb: 10, rnd: () => 0 });
  startHand(g);
  // Replace cards and the rest of the deck deterministically.
  const [AA, KK, QQ] = [parseCards('AsAh'), parseCards('KsKh'), parseCards('QsQh')];
  const used = new Set([...AA, ...KK, ...QQ]);
  g.players[0].cards = AA; g.players[1].cards = KK; g.players[2].cards = QQ;
  const blanks = parseCards('2c 7d 9c 3d 4c').reverse();
  g.deck = [...g.deck.filter((c) => !used.has(c) && !blanks.includes(c)), ...blanks];
  // Everyone goes all in.
  let guard = 0;
  while (g.street !== 'done' && guard++ < 20) {
    const L = legal(g, g.toAct);
    act(g, g.toAct, L.canRaise ? { type: 'raise', to: L.maxTo } : { type: 'call' });
  }
  const chips = g.players.map((p) => p.chips);
  assert.deepEqual(chips, [300, 800, 500], `got ${chips}`); // AA wins 3×100; KK wins side pot 2×400; QQ keeps 500
});

test('folding to a bet gives the pot to the bettor', () => {
  const g = createGame({ players: [{ name: 'A', chips: 1000 }, { name: 'B', chips: 1000 }], rnd: rng(1) });
  startHand(g);
  act(g, g.toAct, { type: 'raise', to: 30 });
  act(g, g.toAct, { type: 'fold' });
  assert.equal(g.street, 'done');
  assert.equal(g.players.reduce((s, p) => s + p.chips, 0), 2000);
  assert.equal(pot(g), 40);
});
