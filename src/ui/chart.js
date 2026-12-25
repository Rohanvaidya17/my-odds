import { HAND_CLASSES } from '../engine/ranges.js';
import { classEquity } from '../engine/preflop.js';
import { state, $, usedCards, villainMode } from './state.js';
import { setHero } from './table.js';

const cache = {}; // opponents -> Float64Array(169)
let job = 0;
let onRankingReady = () => {};

function paint(eq, upto = 169) {
  let lo = 1, hi = 0;
  for (let i = 0; i < upto; i++) { lo = Math.min(lo, eq[i]); hi = Math.max(hi, eq[i]); }
  $('grid').innerHTML = HAND_CLASSES.map((c, i) => {
    if (i >= upto) return `<button data-i="${i}">${c.name}</button>`;
    const t = hi > lo ? (eq[i] - lo) / (hi - lo) : 0.5;
    return `<button data-i="${i}" style="background:color-mix(in oklab,#e2483d ${Math.round(t * 100)}%,#123f30)" title="${c.name}: ${(eq[i] * 100).toFixed(1)}%">${c.name}<small>${(eq[i] * 100).toFixed(0)}</small></button>`;
  }).join('');
  markRange();
}

export function markRange() {
  const on = villainMode() === 'range' && state.range;
  document.querySelectorAll('#grid button').forEach((b) => b.classList.toggle('in', !!on && state.range.classes.has(+b.dataset.i)));
}

function compute(opp) {
  const my = ++job;
  if (cache[opp]) { paint(cache[opp]); $('cStat').textContent = ''; return; }
  const out = new Float64Array(169), sims = opp === 1 ? 1500 : 900;
  let i = 0;
  const step = () => {
    if (my !== job) return;
    const t = performance.now();
    while (i < 169 && performance.now() - t < 30) { out[i] = classEquity(i, opp, sims); i++; }
    $('cStat').textContent = `Simulating ${i} of 169 hands…`;
    paint(out, i);
    if (i < 169) return setTimeout(step, 0);
    cache[opp] = out;
    $('cStat').textContent = `${sims.toLocaleString()} deals per hand`;
    if (opp === 1) { state.ranking = out; onRankingReady(); }
  };
  step();
}

/** Heads-up equity is also the ranking used for "top X%" ranges. */
export function initChart({ rankingReady }) {
  onRankingReady = rankingReady;
  $('cOpp').innerHTML = Array.from({ length: 8 }, (_, i) => `<option value="${i + 1}">${i + 1} random hand${i ? 's' : ''}</option>`).join('');
  $('cOpp').onchange = () => compute(+$('cOpp').value);
  $('grid').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const used = usedCards();
    state.slots.h0 = state.slots.h1 = null;
    const combo = HAND_CLASSES[+b.dataset.i].combos.find(([x, y]) => !used.has(x) && !used.has(y));
    if (!combo) return;
    setHero(combo[0], combo[1]);
    $('calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  compute(1);
}
