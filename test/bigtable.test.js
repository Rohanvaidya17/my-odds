import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equity, parseCards, TABLES, openChart } from '../src/engine/index.js';
import { PLAYABILITY } from '../src/engine/ranking-data.js';

test('equity works with 19 opponents (20 players)', () => {
  const aa = equity({ hero: parseCards('AsAh'), opponents: 19 }, 6000);
  // Pocket aces against 19 random hands win roughly 1 time in 8 or 9.
  assert.ok(aa.equity > 0.08 && aa.equity < 0.17, `AA vs 19: ${aa.equity}`);
  const junk = equity({ hero: parseCards('7c2d'), opponents: 19 }, 6000);
  assert.ok(junk.equity < aa.equity / 2, `72o vs 19: ${junk.equity}`);
});

test('big-table charts are tighter than 7-10 player charts at every seat', () => {
  const score = Float64Array.from(PLAYABILITY);
  for (const s of TABLES[20]) {
    const normal = TABLES[9].find((x) => x.id === s.id);
    assert.ok(s.open < normal.open, `${s.id}: ${s.open} vs ${normal.open}`);
    const n20 = openChart(score, s.open).filter((a) => a === 'raise').length;
    const n9 = openChart(score, normal.open).filter((a) => a === 'raise').length;
    assert.ok(n20 < n9, s.id);
  }
});

test('19 players on tight ranges never throws deals away', async () => {
  const { topPercentRange } = await import('../src/engine/index.js');
  const score = Float64Array.from(PLAYABILITY);
  const r40 = topPercentRange(score, 40).combos;
  const res = equity({ hero: parseCards('KcTh'), board: parseCards('Kh 8d 4c'), opponents: 19, seatRanges: Array(19).fill(r40) }, 4000);
  assert.equal(res.dealt, 4000, 'every deal counted');
  assert.ok(res.equity > 0.005 && res.equity < 0.3, `top pair vs 19: ${res.equity}`); // realistic: with 19 players seeing every card, one pair rarely holds up
  const heads = equity({ hero: parseCards('KcTh'), board: parseCards('Kh 8d 4c'), opponents: 1, seatRanges: [r40] }, 8000);
  assert.ok(heads.equity > res.equity * 2, 'far stronger against one player than nineteen');
});
