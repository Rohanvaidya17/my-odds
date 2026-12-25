import { HAND_CLASSES, classIndexOf, preflopSpot, postflopSpot, sizingSpot, plainHand } from '../engine/index.js';
import { LESSONS } from './lessons.js';
import { initPlay } from './play.js';
import { cardFace } from '../ui/cardFace.js';
import { $, esc, app, local, on } from './app.js';
import { getScore } from './ranking.js';

const KEY = 'train.v1';
const blank = () => ({ played: 0, correct: 0, streak: 0, best: 0, pre: [0, 0], post: [0, 0], size: [0, 0] });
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
  const x = Math.random();
  const kind = mode !== 'mix' ? mode : x < 0.35 ? 'pre' : x < 0.7 ? 'post' : 'size';
  spot = kind === 'pre' ? preflopSpot(score, app.tableSize) : kind === 'post' ? postflopSpot(score) : sizingSpot(score);
  answered = false;
  const hand = plainHand(HAND_CLASSES[classIndexOf(spot.hero[0], spot.hero[1])].name);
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
  const bucket = spot.type === 'preflop' ? 'pre' : spot.type === 'sizing' ? 'size' : 'post';
  stats[bucket] ||= [0, 0];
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
    (spot.close ? `<span class="fine">${spot.type === 'sizing' ? 'There\'s more than one good bet size here: all the green ones count.' : 'This one is close, so either answer counts.'}</span>` : '');
  fb.hidden = false;
  $('tNext').hidden = false;
  drawStats();
  $('tNext').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/* ---------- lessons ---------- */
let done = new Set(local.get('lessons.v1', []));
let openLesson = null;

function drawLessons() {
  const box = $('tLessons');
  if (openLesson !== null) {
    const L = LESSONS[openLesson];
    box.innerHTML = `<article class="card lesson">
      <span class="meta">Lesson ${openLesson + 1} of ${LESSONS.length}</span>
      <h3>${esc(L.title)}</h3>
      <p>${esc(L.idea)}</p>
      <p class="ex"><b>Example:</b> ${esc(L.example)}</p>
      <p class="q">${esc(L.q)}</p>
      <div class="lopts">${L.options.map((o, i) => `<button data-a="${i}">${esc(o)}</button>`).join('')}</div>
      <div id="lFb" hidden></div>
      <div class="acts"><button id="lBack">All lessons</button><button class="go" id="lNext">${openLesson + 1 < LESSONS.length ? 'Next lesson' : 'Done'}</button></div>
    </article>`;
    return;
  }
  box.innerHTML = `<p class="sub2">${done.size} of ${LESSONS.length} done. Each lesson is one idea, an example and a quick check.</p>` +
    LESSONS.map((L, i) => `<button class="card lrow" data-l="${i}"><span class="n">${done.has(L.id) ? '✓' : i + 1}</span><span>${esc(L.title)}</span></button>`).join('');
}

function lessonAnswer(i) {
  const L = LESSONS[openLesson];
  const ok = i === L.answer;
  $('tLessons').querySelectorAll('.lopts button').forEach((b) => {
    b.disabled = true;
    if (+b.dataset.a === L.answer) b.classList.add('right');
    else if (+b.dataset.a === i) b.classList.add('wrong');
  });
  const fb = $('lFb');
  fb.className = 'card ' + (ok ? 'ok' : 'no');
  fb.innerHTML = `<strong>${ok ? 'Right' : 'Not quite'}</strong><span>${esc(L.explain)}</span>`;
  fb.hidden = false;
  if (ok) { done.add(L.id); local.set('lessons.v1', [...done]); }
}

function setView(v) {
  $('tView').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  $('tLessons').hidden = v !== 'lessons';
  $('tPractice').hidden = v !== 'practice';
  $('tPlay').hidden = v !== 'play';
  local.set('train.view', v);
  if (v === 'lessons') drawLessons();
}

export function initTrain() {
  initPlay();
  $('tView').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); });
  $('tLessons').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.l !== undefined) { openLesson = +b.dataset.l; drawLessons(); window.scrollTo(0, 0); return; }
    if (b.dataset.a !== undefined) return lessonAnswer(+b.dataset.a);
    if (b.id === 'lBack') { openLesson = null; drawLessons(); return; }
    if (b.id === 'lNext') { openLesson = openLesson + 1 < LESSONS.length ? openLesson + 1 : null; drawLessons(); window.scrollTo(0, 0); }
  });
  setView(local.get('train.view', 'practice'));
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
