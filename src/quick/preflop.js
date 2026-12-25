import { HAND_CLASSES, TABLES, VS_RAISE, classIndexOf } from '../engine/index.js';
import { $, app, local, on, emit } from './app.js';
import { getScore } from './ranking.js';
import { chartAction, seatName } from './odds.js';

let sit = 'open';
let tapped = null;
const LABEL = { raise: 'Raise', fold: 'Fold', call: 'Call', '3bet': 'Re-raise', check: 'Check' };
const CLS = { raise: 'raise', '3bet': 'tb', call: 'call', fold: '', check: '' };

function myClass() {
  const [a, b] = app.cards;
  return a !== null && b !== null ? classIndexOf(a, b) : null;
}

function draw() {
  $('fSize').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.v === app.tableSize));
  $('fSit').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === sit));
  const seats = TABLES[app.tableSize];
  if (sit === 'open' && !seats.some((s) => s.id === app.seat)) app.seat = 'BTN';
  $('fSeat').innerHTML = (sit === 'open' ? seats : [...seats, { id: 'BB', name: 'Big blind' }])
    .map((s) => `<button data-seat="${s.id}" class="${s.id === app.seat ? 'on' : ''}" title="${s.name}">${s.id === 'UTG1' ? 'UTG+1' : s.id}</button>`).join('');
  $('fSeat').hidden = sit === 'raise';

  if (!getScore()) {
    $('fSum').innerHTML = '<span>Ranking all 169 hands…</span>';
    $('fGrid').innerHTML = '';
    return;
  }
  const acts = HAND_CLASSES.map((_, i) => chartAction(i, app.seat, sit === 'raise' ? 'raise' : 'fold'));
  const me = myClass();
  const seat = seats.find((s) => s.id === app.seat);
  const head = sit === 'raise'
    ? `<b>Facing a raise</b><span>Re-raise the top ${VS_RAISE.threeBet}% of hands, call the next ${VS_RAISE.call - VS_RAISE.threeBet}%, fold the rest.</span>`
    : `<b>${seatName(app.seat)}: open ${seat ? seat.open : 0}% of hands</b><span>When everyone before you folds, raise these and fold the rest.</span>`;
  const focus = tapped ?? me;
  const line = focus !== null
    ? `<span>${focus === me && tapped === null ? 'Your hand' : 'Tapped'}: <b style="font-size:17px">${HAND_CLASSES[focus].name} → ${LABEL[acts[focus]]}</b></span>`
    : '';
  $('fSum').innerHTML = head + line;
  $('fGrid').innerHTML = HAND_CLASSES.map((c, i) =>
    `<button data-i="${i}" class="${CLS[acts[i]]}${i === me ? ' me' : ''}" aria-label="${c.name}: ${LABEL[acts[i]]}">${c.name.replace(/[so]$/, '')}</button>`).join('');
  const n = (a) => acts.filter((x) => x === a).length;
  $('fLeg').innerHTML = sit === 'raise'
    ? `<span><i style="background:#8e1a12"></i>Re-raise ${n('3bet')}</span><span><i style="background:var(--card)"></i>Call ${n('call')}</span><span><i style="background:#123f30"></i>Fold ${n('fold')}</span><span>Suited above the diagonal</span>`
    : `<span><i style="background:var(--red)"></i>Raise ${n('raise')} hand types</span><span><i style="background:#123f30"></i>Fold</span><span>Suited above the diagonal</span>`;
}

export function initPreflop() {
  $('v-preflop').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.parentElement.id === 'fSize') { app.tableSize = +b.dataset.v; local.set('size', app.tableSize); emit('tableSize'); }
    else if (b.parentElement.id === 'fSit') sit = b.dataset.v;
    else if (b.dataset.seat) { app.seat = b.dataset.seat; local.set('seat', app.seat); emit('seat'); }
    else if (b.dataset.i) tapped = +b.dataset.i === tapped ? null : +b.dataset.i;
    draw();
  });
  on('ranking', draw);
  on('rankProgress', (p) => { if (!getScore()) $('fSum').innerHTML = `<span>Ranking all 169 hands… ${Math.round(p * 100)}%</span>`; });
  on('cards', () => { tapped = null; draw(); });
  on('seat', draw);
  draw();
}
