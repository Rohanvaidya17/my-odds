import { potOdds, betMath } from '../engine/odds.js';
import { $ } from './state.js';

const money = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(Math.abs(x) < 10 ? 2 : 0);
const SIZES = [[0.25, '¼ pot'], [0.33, '⅓ pot'], [0.5, '½ pot'], [0.66, '⅔ pot'], [0.75, '¾ pot'], [1, 'Pot'], [1.5, '1.5× pot'], [2, '2× pot']];

function renderCall() {
  const P = +$('pP').value || 0, C = +$('pC').value || 0;
  const E = Math.min(100, Math.max(0, +$('pE').value || 0)) / 100;
  const r = potOdds(P, C, E);
  const v = $('oV');
  if (!r) {
    ['oOdds', 'oNeed', 'oEV', 'oImp'].forEach((id) => ($(id).textContent = '–'));
    v.className = 'verdict';
    v.textContent = 'Enter the amount to call.';
    return;
  }
  const imp = r.impliedNeeded;
  $('oOdds').textContent = r.ratio.toFixed(1) + ' : 1';
  $('oNeed').textContent = (r.needed * 100).toFixed(1) + '%';
  $('oEV').textContent = money(r.ev);
  $('oImp').textContent = imp <= 0 ? 'none' : isFinite(imp) ? imp.toFixed(0) : '∞';
  v.className = 'verdict ' + (r.profitable ? 'y' : 'n');
  v.textContent = r.profitable
    ? `Call is profitable: you have ${(E * 100).toFixed(1)}%, you need ${(r.needed * 100).toFixed(1)}%.`
    : `Folding is better unless you expect to win about ${isFinite(imp) ? imp.toFixed(0) : 'a lot'} more on later streets.`;
}

function renderSizing() {
  const P = +$('sP').value || 0;
  $('sT').innerHTML = SIZES.map(([f, label]) => {
    const B = P * f, m = betMath(P, B);
    return `<tr><td>${label}</td><td>${B.toFixed(0)}</td><td>${(m.bluffMustWork * 100).toFixed(1)}%</td><td>${(m.callerNeeds * 100).toFixed(1)}%</td></tr>`;
  }).join('');
}

/** Called by the calculator when a run finishes. */
export function updateOddsEquity(eq) {
  $('pE').value = (eq * 100).toFixed(1);
  renderCall();
}

export function initOdds() {
  ['pP', 'pC', 'pE'].forEach((id) => ($(id).oninput = renderCall));
  $('sP').oninput = renderSizing;
  renderCall();
  renderSizing();
}
