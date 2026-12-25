import { countOuts } from '../engine/odds.js';
import { CATEGORIES } from '../engine/cards.js';
import { cardFace } from './cardFace.js';
import { $, hero, board, villain, villainMode, onChange } from './state.js';

const p = (x) => (x * 100).toFixed(1) + '%';

function render() {
  const h = hero(), bd = board(), v = villain();
  const exact = villainMode() === 'exact' && v.length === 2;
  const r = countOuts(h, bd, exact ? v : null);
  if (!r) {
    $('outKV').innerHTML = '';
    $('outL').innerHTML = '<p class="stat">Set your hand and a flop or turn above to count outs.</p>';
    return;
  }

  const flop = bd.length === 3;
  $('outKV').innerHTML =
    `<div><small>Outs</small><b>${r.outs}</b></div>` +
    `<div><small>Hit on the next card</small><b>${p(r.nextCard)}</b></div>` +
    (flop ? `<div><small>Hit by the river</small><b>${p(r.byRiver)}</b></div>` : '') +
    `<div><small>Rule of ${flop ? 4 : 2} estimate</small><b>${Math.round(r.ruleOfThumb * 100)}%</b></div>`;

  const groups = Object.entries(r.groups).sort((a, b) => CATEGORIES.indexOf(b[0]) - CATEGORIES.indexOf(a[0]));
  const list = r.outs
    ? groups.map(([name, cs]) =>
        `<div class="og"><b>${name}</b><div class="cs">${cs.map((c) => `<span>${cardFace(c)}</span>`).join('')}</div><span class="stat">${cs.length} card${cs.length > 1 ? 's' : ''}</span></div>`,
      ).join('')
    : '<p class="stat">No cards improve your hand here.</p>';
  const note = exact
    ? r.aheadNow ? '<p class="stat">You are already ahead of opponent 1; check the equity above for how often they draw out on you.</p>' : ''
    : '<p class="stat">Some outs may still lose to a better hand. Set an exact opponent hand to count true outs.</p>';
  $('outL').innerHTML = list + note;
}

export function initOuts() {
  onChange(render);
  $('vMode').addEventListener('change', render);
  render();
}
