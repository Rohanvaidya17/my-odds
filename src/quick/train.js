import { HAND_CLASSES, classIndexOf, preflopSpot, postflopSpot } from '../engine/index.js';
import { cardFace } from '../ui/cardFace.js';
import { $, esc, app, local, on } from './app.js';
import { getScore } from './ranking.js';

const KEY = 'train.v1';
const blank = () => ({ played: 0, correct: 0, streak: 0, best: 0, pre: [0, 0], post: [0, 0] });
let stats = { ...blank(), ...local.get(KEY, {}) };
let mode = local.get('train.mode', 'mix');
let spot = null;
let answered = false;

const pct = (c, n) => (n ? Math.round((c / n) * 100) + '%' : '–');

function drawStats() {
  $('tStats').innerHTML =
    `<div><small>Right</small><b>${pct(stats.correct, stats.played)}</b></div>` +
    `<div><small>Streak</small><b>${stats.streak}</b></div>` +
    `<div><small>Best streak</small><b>${stats.best}</b></div>`;
  $('tMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === mode));
}

function cards(list) {
  return list.map((c) => `<span class="c">${cardFace(c)}</span>`).join('');
}

function next() {
  const score = getScore();
  if (!score) return;
  const kind = mode === 'pre' ? 'pre' : mode === 'post' ? 'post' : Math.random() < 0.4 ? 'pre' : 'post';
  spot = kind === 'pre' ? preflopSpot(score, app.tableSize) : postflopSpot(score);
  answered = false;
  const hand = HAND_CLASSES[classIndexOf(spot.hero[0], spot.hero[1])].name;
  $('tSpot').innerHTML = `
    <p class="prompt">${esc(spot.prompt)}</p>
    <div class="rowc"><span class="l">You</span>${cards(spot.hero)}<span class="meta" style="margin-inline-start:6px">${hand}</span></div>
    ${spot.board.length ? `<div class="rowc"><span class="l">Board</span>${cards(spot.board)}</div>` : ''}
    <p class="sub2" style="margin:0">What do you do?</p>`;
  $('tOpts').innerHTML = spot.options.map((o) => `<button data-o="${o}">${o}</button>`).join('');
  $('tFb').hidden = true;
  $('tNext').hidden = true;
}

function answer(choice) {
  if (answered || !spot) return;
  answered = true;
  const ok = spot.accept.includes(choice);
  const bucket = spot.type === 'preflop' ? 'pre' : 'post';
  stats.played++;
  stats[bucket][1]++;
  if (ok) { stats.correct++; stats[bucket][0]++; stats.streak++; stats.best = Math.max(stats.best, stats.streak); }
  else stats.streak = 0;
  local.set(KEY, stats);

  $('tOpts').querySelectorAll('button').forEach((b) => {
    b.disabled = true;
    if (spot.accept.includes(b.dataset.o)) b.classList.add('right');
    else if (b.dataset.o === choice) b.classList.add('wrong');
  });
  const head = ok ? (spot.close && choice !== spot.answer ? 'Fine: it’s close' : 'Right') : `Better: ${spot.answer}`;
  const fb = $('tFb');
  fb.className = 'card ' + (ok ? 'ok' : 'no');
  fb.innerHTML = `<strong>${head}</strong><span>${esc(spot.why)}</span>` +
    (spot.close ? '<span class="fine">This one is close, so either answer counts.</span>' : '');
  fb.hidden = false;
  $('tNext').hidden = false;
  drawStats();
  $('tNext').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

export function initTrain() {
  $('tOpts').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) answer(b.dataset.o);
  });
  $('tNext').onclick = next;
  $('tMode').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    mode = b.dataset.v;
    local.set('train.mode', mode);
    drawStats();
    next();
  });
  let armed = false;
  $('tReset').onclick = () => {
    if (!armed) { armed = true; $('tReset').textContent = 'Tap again to reset'; setTimeout(() => { armed = false; $('tReset').textContent = 'Reset my score'; }, 3000); return; }
    stats = blank(); local.set(KEY, stats); drawStats();
    $('tReset').textContent = 'Reset my score'; armed = false;
  };
  on('ranking', () => { if (!spot) next(); });
  on('rankProgress', (p) => { if (!getScore()) $('tSpot').innerHTML = `<p class="sub2">Getting the practice table ready… ${Math.round(p * 100)}%</p>`; });
  drawStats();
  if (getScore()) next();
}
