import { createEquityRun } from '../engine/equity.js';
import { evaluate } from '../engine/evaluator.js';
import { CATEGORIES } from '../engine/cards.js';
import { topPercentRange } from '../engine/ranges.js';
import { state, $, hero, board, villain, villainMode, onChange } from './state.js';
import { updateOddsEquity } from './odds.js';
import { markRange } from './chart.js';

const CHUNK = 5000;
const pct = (x) => (x * 100).toFixed(1) + '%';
let job = 0, timer = 0;

function message(text) {
  $('eq').textContent = '–';
  $('eqL').textContent = text;
  $('wtl').innerHTML = $('dist').innerHTML = '';
  $('meta').textContent = '';
}

export function buildRange() {
  if (!state.ranking) { state.range = null; $('rangeN').textContent = 'ranking hands…'; return; }
  state.range = topPercentRange(state.ranking, +$('range').value);
  $('rangeN').textContent = `${state.range.comboCount} combos, ${state.range.classes.size} hand types`;
}

export function schedule() {
  clearTimeout(timer);
  timer = setTimeout(run, 120);
}

export function run() {
  const my = ++job;
  const h = hero(), bd = board(), v = villain(), mode = villainMode(), opp = +$('opp').value;

  $('nowH').textContent = h.length === 2 && bd.length >= 3 ? 'You have: ' + CATEGORIES[evaluate([...h, ...bd]) >> 20] : '';
  if (h.length < 2) return message('Pick your two hole cards');
  if (bd.length === 1 || bd.length === 2) return message('Board needs 0, 3, 4 or 5 cards');
  if (mode === 'exact' && v.length < 2) return message('Pick both of opponent 1’s cards');
  if (mode === 'range' && !state.range) { message('Ranking hands, one moment…'); setTimeout(() => my === job && run(), 400); return; }

  const runner = createEquityRun({
    hero: h, board: bd, opponents: opp,
    villainMode: mode === 'rand' ? 'random' : mode,
    villainCards: mode === 'exact' ? v : undefined,
    rangeCombos: mode === 'range' ? state.range.combos : undefined,
    rangeAll: true,
  });
  const total = +$('sims').value, t0 = performance.now();
  let done = 0;

  const step = () => {
    if (my !== job) return; // a newer run started
    const r = runner.step(Math.min(CHUNK, total - done));
    done += CHUNK;
    render(r, opp, performance.now() - t0);
    if (done < total) setTimeout(step, 0);
    else updateOddsEquity(r.equity);
  };
  step();
}

function render(r, opp, ms) {
  $('eq').textContent = pct(r.equity);
  $('eqL').textContent = `equity against ${opp} opponent${opp > 1 ? 's' : ''}`;
  $('wtl').innerHTML = [['Win', r.win, 'w'], ['Tie', r.tie, ''], ['Lose', r.lose, '']]
    .map(([l, x, c]) => `<div class="bar ${c}"><span>${l}</span><i><u style="width:${x * 100}%"></u></i><em>${pct(x)}</em></div>`)
    .join('');
  const mx = Math.max(...r.categories);
  $('dist').innerHTML = CATEGORIES.map((c, i) => [c, r.categories[i]])
    .reverse()
    .filter(([, x]) => x > 0)
    .map(([c, x]) => `<div class="bar"><span>${c}</span><i><u style="width:${(x / mx) * 100}%"></u></i><em>${pct(x)}</em></div>`)
    .join('');
  $('meta').textContent = `${r.dealt.toLocaleString()} hands dealt out${r.skipped ? ` (${r.skipped} skipped: range blocked)` : ''} · ${Math.round(ms)} ms`;
}

export function initCalc() {
  $('opp').innerHTML = Array.from({ length: 8 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  const modeUI = () => {
    $('rangeBox').hidden = villainMode() !== 'range';
    // Opponent card slots only matter when reviewing a hand where you saw their cards.
    $('vSeat').hidden = villainMode() !== 'exact';
    if (villainMode() !== 'exact' && state.active[0] === 'v') { state.active = 'h0'; }
    markRange();
  };
  $('vMode').addEventListener('change', () => { modeUI(); schedule(); });
  $('opp').onchange = schedule;
  $('sims').onchange = schedule;
  $('run').onclick = run;
  $('range').oninput = () => { $('rangeV').textContent = $('range').value; buildRange(); markRange(); schedule(); };
  onChange(schedule);
  modeUI();
}
