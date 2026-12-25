// Play against six bots, with a coach that uses the app's own maths.

import {
  createGame, startHand, act, legal, botAction, pot, BOT_STYLES, handName,
  HAND_CLASSES, TABLES, classIndexOf, openChart, vsRaiseChart, openSize, plainHand,
  createEquityRun, advise, betPlan, raiseSize, boardTexture, rangeBreakdown, countOuts,
  flopOdds, nextCardOdds, topPercentRange,
} from '../engine/index.js';
import { cardFace } from '../ui/cardFace.js';
import { $, esc, local, on } from './app.js';
import { getScore } from './ranking.js';

const BOTS = [
  { name: 'Maya', style: 'shark' }, { name: 'Leo', style: 'station' }, { name: 'Priya', style: 'regular' },
  { name: 'Sam', style: 'maniac' }, { name: 'Jules', style: 'rock' }, { name: 'Omar', style: 'regular' },
];
const ME = 6; // your seat index (bots are 0-5)
const BOT_DELAY = 550;

let g = null;
let coachOn = local.get('play.coach', true);
let stylesOn = local.get('play.styles', true);
let advice = null;  // current coach suggestion for you
let review = [];    // your decisions this hand: {street, say, did, match}
let flopCache = null;
let botTimer = 0;
const rangeCache = {};

const card = (c) => `<span>${cardFace(c)}</span>`;
const back = '<span><i class="back"></i></span>';
const p = (x) => Math.round(x * 100) + '%';

function newGame() {
  const saved = local.get('play.chips', null);
  g = createGame({
    players: [...BOTS.map((b, i) => ({ ...b, chips: saved?.[i] || 1000 })), { name: 'You', chips: saved?.[ME] || 1000 }],
    sb: 5, bb: 10,
  });
}

function saveChips() { local.set('play.chips', g.players.map((q) => q.chips)); }

/* ---------- positions (7-handed) ---------- */
function seatId(i) {
  const active = g.players.filter((q) => q.inHand).map((q) => q.id);
  const n = active.length;
  const dist = (active.indexOf(i) - active.indexOf(g.button) + n) % n;
  if (dist === 0) return 'BTN';
  if (dist === 1) return n === 2 ? 'BB' : 'SB';
  if (dist === 2) return 'BB';
  const fromEnd = n - dist; // 1 = cutoff
  return ['CO', 'HJ', 'LJ', 'MP', 'UTG1', 'UTG'][fromEnd - 1] || 'UTG';
}

function rangeFor(pct) {
  const score = getScore();
  if (!score || pct >= 100) return null;
  return (rangeCache[pct] ||= topPercentRange(score, pct)).combos;
}

/* ---------- coach ---------- */
function coach() {
  const me = g.players[ME];
  const L = legal(g, ME);
  const bots = g.players.filter((q) => q.id !== ME && q.inHand && !q.folded);
  const score = getScore();
  const seatRanges = bots.map((b) => rangeFor(BOT_STYLES[b.style].pct));
  const eq = createEquityRun({ hero: me.cards, board: g.board, opponents: bots.length, seatRanges }).step(4000).equity;
  const potNow = L.pot;
  let say, why, action;

  if (g.street === 'preflop' && score) {
    const ci = classIndexOf(me.cards[0], me.cards[1]);
    const seat = seatId(ME);
    const raised = g.currentBet > g.bb;
    const limpers = g.players.filter((q) => q.id !== ME && q.inHand && !q.folded && q.bet === g.bb && q.id !== g.bbI).length;
    const hand = plainHand(HAND_CLASSES[ci].name);
    const seatWords = (TABLES[9].find((x) => x.id === seat) || { name: seat === 'BB' ? 'big blind' : 'your seat' }).name.toLowerCase();
    if (raised) {
      const a = vsRaiseChart(score)[ci];
      if (a === '3bet') { const to = g.currentBet * (['CO', 'BTN'].includes(seat) ? 3 : 4); action = { type: 'raise', to }; say = `Raise again to ${Math.min(to, L.maxTo)}`; why = `${hand} is one of the best hands, so raise again.`; }
      else if (a === 'call') { action = { type: 'call' }; say = `Call ${L.toCall}`; why = `${hand} is good enough to call, but not to raise again.`; }
      else { action = L.canCheck ? { type: 'check' } : { type: 'fold' }; say = L.canCheck ? 'Check' : 'Fold'; why = `${hand} isn't strong enough when someone has raised.`; }
    } else {
      const t = TABLES[9].find((s) => s.id === seat);
      const pct = seat === 'BB' ? 20 : t ? t.open : 27;
      const inRange = openChart(score, limpers ? Math.max(8, Math.round(pct * 0.8)) : pct)[ci] === 'raise';
      if (inRange && L.canRaise) {
        const bb = openSize({ limpers }).bb;
        action = { type: 'raise', to: bb * g.bb };
        say = `Raise to ${Math.min(bb * g.bb, L.maxTo)}`;
        why = `${hand} is good enough to play from your seat (${seatWords}). ${openSize({ limpers }).why}`;
      } else if (L.canCheck) { action = { type: 'check' }; say = 'Check'; why = `${hand} isn't worth raising here. Check and see the next cards for free.`; }
      else { action = { type: 'fold' }; say = 'Fold'; why = `${hand} is too weak to play from your seat (${seatWords}).`; }
    }
  } else if (L.toCall > 0) {
    const a = advise({ equity: eq, opponents: bots.length, pot: potNow, toCall: L.toCall });
    if (a.action === 'Raise' && L.canRaise) {
      const rs = raiseSize(g.currentBet, boardTexture(g.board).wet);
      const to = Math.min(L.maxTo, Math.max(L.minTo, Math.round(g.currentBet * (boardTexture(g.board).wet ? 3.5 : 3))));
      action = { type: 'raise', to }; say = `Raise to ${to}`; why = `You win ${p(eq)} and need ${p(a.needed)}. ${rs.why}`;
    } else if (a.action === 'Fold') { action = { type: 'fold' }; say = 'Fold'; why = a.why; }
    else { action = { type: 'call' }; say = `Call ${L.toCall}`; why = a.why; }
  } else {
    let ahead = 1;
    for (const r of seatRanges) ahead = Math.min(ahead, rangeBreakdown(me.cards, g.board, r || undefined).ahead);
    const outs = g.board.length < 5 ? countOuts(me.cards, g.board).outs : 0;
    const bp = betPlan({ equity: eq, ahead, pot: potNow, opponents: bots.length, board: g.board, outs });
    if (bp.action === 'Bet' && L.canRaise) { const to = Math.max(L.minTo, Math.min(L.maxTo, bp.amount)); action = { type: 'raise', to }; say = `Bet ${to}`; }
    else { action = { type: 'check' }; say = 'Check'; }
    why = bp.why;
  }

  // What could come next.
  let next = '';
  if (g.street === 'preflop') {
    flopCache ||= flopOdds(me.cards);
    next = 'On the first 3 table cards: ' + flopCache.rows.slice(0, 2).map((r) => `${r.label.replace(/ \(.*\)/, '').toLowerCase()} ${p(r.p)}`).join(', ');
  } else if (g.board.length < 5) {
    const n = nextCardOdds(me.cards, g.board);
    next = `The next card makes your hand better ${p(n.improve)} of the time.`;
  }
  return { eq, say, why, action, next, opp: bots.length };
}

/* ---------- drawing ---------- */
function draw() {
  if (!g) return;
  const done = g.street === 'done';
  const winners = new Set((g.result?.winners || []).map((w) => w.id));
  $('pInfo').textContent = g.handNo ? `Hand ${g.handNo} · blinds ${g.sb}/${g.bb}` : 'Blinds 5/10';
  $('pBots').innerHTML = BOTS.map((b, i) => {
    const q = g.players[i];
    const show = done && g.result?.showdown && !q.folded && q.inHand;
    const cls = ['bot', g.toAct === i ? 'turn' : '', q.folded || !q.inHand ? 'out' : '', winners.has(i) ? 'win' : ''].join(' ');
    return `<div class="${cls}">
      ${g.button === i ? '<span class="dbtn">D</span>' : ''}
      <b>${esc(q.name)}</b>
      ${stylesOn ? `<span class="sty">${BOT_STYLES[q.style].label}</span>` : ''}
      <span class="chips">${q.chips.toLocaleString()}${q.bet ? ` · bet ${q.bet}` : ''}</span>
      <span class="act">${esc(q.chips === 0 && !q.inHand ? 'Busted' : q.last || '')}</span>
      <div class="hc">${q.inHand && !q.folded ? (show ? q.cards.map(card).join('') : back + back) : ''}</div>
    </div>`;
  }).join('');
  $('pBoard').innerHTML = Array.from({ length: 5 }, (_, k) => (g.board[k] !== undefined ? card(g.board[k]) : '<span class="e"></span>')).join('');
  $('pPot').textContent = g.handNo ? `Pot ${pot(g).toLocaleString()}` : '';
  const me = g.players[ME];
  $('pMe').className = 'me' + (g.toAct === ME ? ' turn' : '');
  $('pMe').innerHTML = `${g.button === ME ? '<span class="dbtn">D</span>' : ''}
    <div class="hc">${me.cards.length ? me.cards.map(card).join('') : back + back}</div>
    <div><b>You</b> · ${me.chips.toLocaleString()} chips${me.bet ? ` · bet ${me.bet}` : ''}<br>
    <span class="meta">${me.cards.length && g.board.length >= 3 ? handName(me, g.board)   : g.handNo && me.inHand ? ((TABLES[9].find((x) => x.id === seatId(ME)) || { name: seatId(ME) === 'BB' ? 'Big blind' : '' }).name) : ''}${me.last ? ' · ' + esc(me.last) : ''}</span></div>`;
  $('pLog').innerHTML = [...g.log].reverse().map((l) => `<span>${esc(l)}</span>`).join('');

  // Coach + actions
  const myTurn = g.toAct === ME && !done;
  if (myTurn) {
    advice = coach();
    $('pCoach').hidden = !coachOn;
    if (coachOn) {
      $('pCoach').innerHTML = `<div class="row1"><b>${p(advice.eq)}</b><span class="meta">chance to win against ${advice.opp} player${advice.opp > 1 ? 's' : ''}</span></div>
        <span class="say">Coach: ${esc(advice.say)}</span><span class="why">${esc(advice.why)}</span>
        ${advice.next ? `<span class="why">${esc(advice.next)}</span>` : ''}
        <button class="do" id="pDo">Do it</button>`;
    }
    const L = legal(g, ME);
    const potNow = L.pot;
    const sizes = g.street === 'preflop'
      ? [[g.currentBet > g.bb ? g.currentBet * 3 : g.bb * 3, g.currentBet > g.bb ? '3× their raise' : '3× big blind'], [g.currentBet > g.bb ? g.currentBet * 4 : g.bb * 5, g.currentBet > g.bb ? '4× their raise' : '5× big blind']]
      : L.canCheck
        ? [[Math.round(potNow / 3), '⅓ pot'], [Math.round(potNow * 0.75), '¾ pot']]
        : [[g.currentBet * 3, '3×'], [g.currentBet + potNow + L.toCall, 'Pot']];
    const btn = (type, label, sub, to, cls = '') => `<button class="${cls}" data-t="${type}" ${to ? `data-to="${to}"` : ''}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
    const word = L.canCheck ? 'Bet' : 'Raise';
    $('pActs').innerHTML =
      btn('fold', 'Fold', '', 0, 'f') +
      btn(L.canCheck ? 'check' : 'call', L.canCheck ? 'Check' : `Call ${L.toCall}`, L.toCall && L.toCall >= me.chips ? 'all in' : '', 0) +
      (L.canRaise ? sizes.map(([to, lab]) => { const t = Math.max(L.minTo, Math.min(L.maxTo, Math.round(to))); return btn('raise', `${word} ${t}`, t >= L.maxTo ? 'all in' : lab, t); }).join('') + btn('raise', 'All in', `${L.maxTo}`, L.maxTo) : '');
  } else {
    $('pCoach').hidden = true;
    $('pCoach').innerHTML = '';
    $('pActs').innerHTML = done || !g.handNo
      ? `<button class="go" id="pDeal">${g.handNo ? 'Deal next hand' : 'Deal first hand'}</button>${me.chips === 0 ? '<button class="go" id="pRebuy">Rebuy 1,000</button>' : ''}`
      : '<button disabled style="grid-column:1/-1">Bots are thinking…</button>';
  }

  if (done && g.result) {
    const ws = g.result.winners.map((w) => `${w.id === ME ? 'You' : esc(g.players[w.id].name)} won ${w.amount}${w.hand ? ` with ${w.hand.toLowerCase()}` : ''}`).join('. ');
    const matched = review.filter((r) => r.match).length;
    $('pResult').innerHTML = `<strong>${winners.has(ME) ? 'You win!' : 'Hand over'}</strong><span>${ws}.</span>` +
      (review.length && coachOn !== null ? `<span class="meta">Your decisions: matched the coach ${matched} of ${review.length}.${review.filter((r) => !r.match).map((r) => ` ${r.street === 'before the flop' ? 'Before the flop' : 'On the ' + r.street}, the coach said “${esc(r.say)}”, you chose ${esc(r.did)}.`).join('')}</span>` : '');
    $('pResult').hidden = false;
  } else $('pResult').hidden = true;
}

/* ---------- flow ---------- */
function runBots() {
  clearTimeout(botTimer);
  if (!g || g.street === 'done' || g.toAct === ME || g.toAct < 0) { draw(); return; }
  draw();
  botTimer = setTimeout(() => {
    const i = g.toAct;
    if (i >= 0 && i !== ME && g.street !== 'done') act(g, i, botAction(g, i, { score: getScore(), sims: 250 }));
    if (g.street === 'done') saveChips();
    runBots();
  }, BOT_DELAY);
}

function deal() {
  if (!getScore()) return;
  // Bots that bust come back with a fresh stack so the table stays full.
  for (let i = 0; i < BOTS.length; i++) if (g.players[i].chips === 0) g.players[i].chips = 1000;
  review = []; flopCache = null;
  if (!startHand(g)) return;
  runBots();
}

const family = (t) => (t === 'raise' ? 'raise' : t === 'check' ? 'check' : t);

function myAction(a, label) {
  if (g.toAct !== ME) return;
  if (advice) {
    const match = family(a.type) === family(advice.action.type) || (a.type === 'call' && advice.action.type === 'check');
    review.push({ street: g.street === 'preflop' ? 'before the flop' : g.street, say: advice.say, did: label, match });
  }
  act(g, ME, a);
  if (g.street === 'done') saveChips();
  runBots();
}

export function initPlay() {
  newGame();
  $('pCoachOn').checked = coachOn;
  $('pStylesOn').checked = stylesOn;
  $('pCoachOn').onchange = () => { coachOn = $('pCoachOn').checked; local.set('play.coach', coachOn); draw(); };
  $('pStylesOn').onchange = () => { stylesOn = $('pStylesOn').checked; local.set('play.styles', stylesOn); draw(); };
  $('tPlay').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'pDeal') return deal();
    if (b.id === 'pRebuy') { g.players[ME].chips = 1000; saveChips(); return deal(); }
    if (b.id === 'pDo' && advice) return myAction(advice.action, advice.say);
    if (b.dataset.t) {
      const label = b.firstChild.textContent.trim();
      return myAction(b.dataset.t === 'raise' ? { type: 'raise', to: +b.dataset.to } : { type: b.dataset.t }, label);
    }
  });
  on('ranking', draw);
  draw();
}
