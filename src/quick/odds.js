import {
  RANKS, SUIT_SYMBOLS, CATEGORIES, HAND_CLASSES, TABLES,
  evaluate, createEquityRun, countOuts, advise, openChart, vsRaiseChart, classIndexOf,
  rangeBreakdown, ALL_COMBOS, PLURAL, betPlan, openSize, raiseSize, boardTexture, plainHand, plainHandShort,
  flopOdds, nextCardOdds, SUIT_SYMBOLS as SYM,
} from '../engine/index.js';
import { cardFace } from '../ui/cardFace.js';
import { $, esc, app, local, on, emit, styleOf, aggrOf, haptic, toast } from './app.js';
import { data } from './store.js';
import { rangeFor, getScore } from './ranking.js';

const CHUNK = 6000;
// Big tables evaluate many more hands per deal, so use fewer deals (still accurate to about ±1%).
const simsFor = (players) => (players > 10 ? 12000 : players > 6 ? 20000 : 30000);
export const MAX_OTHERS = 19; // up to 20 players including you
const cards = app.cards;
let active = 0;
let others = local.get('opp', 1);
let before = 'fold'; // preflop: 'fold' | 'limp1' | 'limp2' | 'raise'
let lastBeat = null; // rangeBreakdown for the current board
let betF = 0;        // their bet as a share of the pot: 0 none, .33 small, .5 medium, 1 big, 2 all in

/** Pot and call: exact chips if entered, otherwise worked out from the bet size buttons. */
function money() {
  const pot = +$('qPot').value || 0, call = +$('qCall').value || 0;
  if (pot > 0 || call > 0) return { pot, toCall: call, exact: true };
  const base = 100, bet = Math.round(base * betF);
  return { pot: base + bet, toCall: bet, exact: false };
}
const picked = new Set(); // player ids in this hand

const ACT = { raise: 'Raise', fold: 'Fold', call: 'Call', '3bet': 'Raise again', check: 'Check' };
const seats = () => [...TABLES[app.tableSize], { id: 'BB', name: 'Big blind' }];
export const seatName = (id) => (seats().find((s) => s.id === id) || {}).name || id;

/* ---------- preflop chart decision (shared with the Preflop tab) ---------- */
// situation: 'fold' (folded to you), 'limp1'/'limp2' (players limped), 'raise' (true also means raise)
export function chartAction(ci, seatId, situation) {
  const score = getScore();
  if (!score) return null;
  if (situation === true || situation === 'raise') return vsRaiseChart(score)[ci];
  const limped = typeof situation === 'string' && situation.startsWith('limp');
  const seat = TABLES[app.tableSize].find((s) => s.id === seatId);
  if (seatId === 'BB' && !limped) return 'check';
  // Raising over limpers ("isolating") wants a slightly tighter range than opening.
  const pct = seat ? seat.open : seatId === 'BB' ? 20 : 27;
  return openChart(score, limped ? Math.max(8, Math.round(pct * 0.8)) : pct)[ci];
}

/* ---------- drawing ---------- */
const slot = (i) =>
  `<button data-s="${i}" class="${i === active ? 'on' : ''}" aria-label="${i < 2 ? 'Hand' : 'Board'} card">${cards[i] === null ? '' : cardFace(cards[i])}</button>`;
const used = () => new Set(cards.filter((c) => c !== null));

function drawCards() {
  $('qH').innerHTML = slot(0) + slot(1);
  $('qB').innerHTML = [2, 3, 4, 5, 6].map(slot).join('');
  // Card keyboard: one tap per card. Rows by suit, four-colour so hearts and
  // diamonds are easy to tell apart at a glance.
  const u = used();
  $('qK').innerHTML = [0, 1, 2, 3].map((st) => Array.from({ length: 13 }, (_, i) => {
    const c = (12 - i) * 4 + st;
    const mine = cards[active] === c;
    const off = u.has(c) && !mine;
    return `<button data-c="${c}" class="k s${st}${mine ? ' sel' : ''}" ${off ? 'disabled' : ''} aria-label="${RANKS[c >> 2]} of ${['spades', 'hearts', 'diamonds', 'clubs'][st]}">${RANKS[c >> 2] === 'T' ? '10' : RANKS[c >> 2]}<i>${SUIT_SYMBOLS[st]}</i></button>`;
  }).join('')).join('');
  const postflop = cards.slice(2).some((c) => c !== null);
  $('preBox').hidden = postflop;
  $('qBetSize').hidden = !postflop;
}

function drawWho() {
  for (const id of [...picked]) if (!data.players.some((p) => p.id === id)) picked.delete(id);
  const ps = [...data.players].sort((a, b) => a.name.localeCompare(b.name));
  $('qWho').innerHTML = ps.length
    ? ps.map((p) => `<button data-p="${esc(p.id)}" class="${picked.has(p.id) ? 'on' : ''}" aria-pressed="${picked.has(p.id)}">${esc(p.name)}<small>${styleOf(p).short} · ${aggrOf(p).label.toLowerCase()}</small></button>`).join('')
    : '<span class="hint">Add the people you play with under Players, then tap them here.</span>';
  $('oLab').textContent = picked.size ? 'Anyone else in the hand' : 'Other players in the hand';
  $('styleLab').textContent = picked.size ? 'The others usually' : 'They usually';
  $('oN').textContent = others;
  $('styleBox').hidden = picked.size > 0 && others === 0;
  drawSetupSummary();
}

function drawSetupSummary() {
  const names = [...picked].map((id) => data.players.find((p) => p.id === id)?.name).filter(Boolean);
  const n = names.length + others;
  const style = $('qStyle').selectedOptions[0]?.textContent.replace(/ \(.*\)/, '').toLowerCase() || 'normal';
  const who = names.length ? names.join(', ') + (others ? ` + ${others} more` : '') : `${n} other player${n === 1 ? '' : 's'}, ${style}`;
  $('qSetupSum').textContent = `${seatName(app.seat)} · ${who}`;
}

function drawSeat() {
  $('qSeat').innerHTML = seats().map((s) => `<option value="${s.id}" ${s.id === app.seat ? 'selected' : ''}>${s.name}</option>`).join('');
  if (!seats().some((s) => s.id === app.seat)) { app.seat = 'BTN'; $('qSeat').value = 'BTN'; }
  drawSetupSummary();
}

function place(c) {
  if (cards[active] === c) { cards[active] = null; drawCards(); emit('cards'); schedule(); return; }
  if (used().has(c)) return;
  cards[active] = c;
  const next = cards.findIndex((x, i) => x === null && i > active);
  active = next >= 0 ? next : cards.indexOf(null) >= 0 ? cards.indexOf(null) : active;
  drawCards();
  emit('cards');
  schedule();
}

/* ---------- simulate ---------- */
let job = 0, timer = 0;
function schedule(ms = 80) { clearTimeout(timer); timer = setTimeout(run, ms); }

function bar(eq, text, cls = '') {
  $('qBarEq').textContent = eq;
  $('qBarAct').textContent = text;
  $('qBar').className = 'abar ' + cls;
}

function show(text) {
  bar('–', text);
  $('qBeat').hidden = true;
  $('qNext').hidden = true;
  $('qEq').textContent = '–';
  $('qEqL').textContent = text;
  $('qV').className = 'vd';
  $('qF').innerHTML = '';
}

function seatPlan(facingBet) {
  const plan = [];
  const notes = [];
  for (const id of picked) {
    const p = data.players.find((x) => x.id === id);
    if (!p) continue;
    let pct = styleOf(p).pct;
    // A bet narrows what someone holds: passive players rarely bet without a hand,
    // aggressive players bet with more.
    if (facingBet && p.aggr === 'passive') { pct = Math.max(5, Math.round(pct / 2)); notes.push(`${p.name} is passive, so a bet from them is read as strong`); }
    if (facingBet && p.aggr === 'aggressive') pct = Math.min(100, Math.round(pct * 1.25));
    plan.push(pct);
  }
  for (let i = 0; i < others; i++) plan.push(+$('qStyle').value);
  return { plan, notes };
}

function run() {
  const my = ++job;
  const hero = cards.slice(0, 2).filter((c) => c !== null);
  const board = cards.slice(2).filter((c) => c !== null);
  if (hero.length < 2) return show('Tap your two cards');
  if (board.length === 1 || board.length === 2) return show('Add the rest of the flop');
  const { toCall } = money();
  const { plan, notes } = seatPlan(toCall > 0);
  if (!plan.length) return show('Add at least one opponent');

  const seatRanges = plan.map((pct) => rangeFor(pct)?.combos || null);
  drawBeat(hero, board, seatRanges[0], plan[0], plan.length);
  drawNext(hero, board);
  const pending = plan.some((pct) => pct < 100) && !getScore();
  const runner = createEquityRun({ hero, board, opponents: plan.length, seatRanges });
  let done = 0;
  const step = () => {
    if (my !== job) return;
    const r = runner.step(CHUNK);
    done += CHUNK;
    render(hero, board, r, plan.length, pending, notes);
    if (done < simsFor(plan.length + 1)) setTimeout(step, 0);
  };
  step();
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** Who’s ahead of you right now, against the first opponent's likely hands. */
function drawBeat(hero, board, combos, pctRange, opp) {
  const box = $('qBeat');
  if (board.length < 3) { box.hidden = true; lastBeat = null; return; }
  const b = rangeBreakdown(hero, board, combos || ALL_COMBOS);
  lastBeat = b;
  const first = [...picked].map((id) => data.players.find((p) => p.id === id)).find(Boolean);
  const who = first ? esc(first.name) + '’s' : opp > 1 ? 'the first opponent’s' : 'their';
  const p = (x) => Math.round(x * 100) + '%';
  const groups = b.beatenBy.slice(0, 4).map((g) => {
    const names = [...new Set(g.hands.map(plainHandShort))];
    const shown = names.slice(0, 4).join(', ');
    const more = names.length > 4 ? ` +${names.length - 4} more` : '';
    return `<div class="grp"><span>${cap(PLURAL[g.category] || g.category)}</span><code>${shown}${more}</code><em>${p(g.combos / (b.total || 1))}</em></div>`;
  }).join('');
  box.innerHTML = `<div class="head">Right now you beat <b>${p(b.ahead)}</b> of the hands ${who === 'their' ? 'they' : who.replace(/’s$/, '')} might have.</div>
    <div class="barx" aria-hidden="true"><i class="a" style="width:${b.ahead * 100}%"></i><i class="t" style="width:${b.tie * 100}%"></i><i class="b" style="width:${b.behind * 100}%"></i></div>
    ${b.beatenBy.length ? `<span class="fine" style="margin:0">Hands that would beat you right now${board.length < 5 ? ' (the next cards can change this)' : ''}:</span>${groups}` : '<span class="fine" style="margin:0">None of the hands they might have beats you right now.</span>'}`;
  box.hidden = false;
}

/** What could come next: flop odds before the flop, next-card odds after it. */
let flopMemo = { key: '', v: null };
function drawNext(hero, board) {
  const box = $('qNext');
  const row = (label, x) => x <= 0 ? '' : `<div class="r"><span>${label}</span><i><u style="width:${Math.min(100, x * 100)}%"></u></i><em>${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%</em></div>`;
  if (board.length === 0) {
    const key = hero.join(',');
    if (flopMemo.key !== key) flopMemo = { key, v: flopOdds(hero) };
    box.innerHTML = `<div class="head">When the first 3 table cards come, your chance of…</div>${flopMemo.v.rows.map((r) => row(r.label, r.p)).join('')}
      <span class="fine" style="margin:0">Counted over all ${flopMemo.v.flops.toLocaleString()} possible flops.</span>`;
  } else if (board.length < 5) {
    const n = nextCardOdds(hero, board);
    box.innerHTML = `<div class="head">The next card…</div>${row('Makes your hand better', n.improve)}${row('Matches a card on the table', n.pairsBoard)}${row('Is higher than every table card', n.overcard)}${n.flushOnBoard ? row('Makes 3 of one suit on the table', n.flushOnBoard) : ''}
      <div class="suits">${n.bySuit.map((x, s) => `<span style="color:${['inherit', '#ff8a80', '#7fb0ff', '#7fe0ae'][s]}">${SYM[s]} ${Math.round(x * 100)}%</span>`).join('')}</div>
      <span class="fine" style="margin:0">Out of the ${n.unseen} cards you can't see.</span>`;
  } else { box.hidden = true; return; }
  box.insertAdjacentHTML('beforeend', '<span class="fine" style="margin:0">Every hand is a fresh shuffle, so earlier hands don\'t change these odds. Only the cards you can see right now do.</span>');
  box.hidden = false;
}

function render(hero, board, r, opp, pending, notes) {
  const m = money();
  const pot = m.pot, toCall = m.toCall;
  $('qEq').textContent = Math.round(r.equity * 100) + '%';
  $('qEqL').textContent = `chance to win against ${opp} other player${opp > 1 ? 's' : ''}`;

  let action, why, size = '';
  const ci = classIndexOf(hero[0], hero[1]);
  const chart = !board.length ? chartAction(ci, app.seat, before) : null;
  if (chart) {
    action = ACT[chart];
    const hand = plainHand(HAND_CLASSES[ci].name);
    const seat = (TABLES[app.tableSize].find((x) => x.id === app.seat) || { short: 'big blind' }).short;
    const limpers = before === 'limp1' ? 1 : before === 'limp2' ? 2 : 0;
    const late = ['CO', 'BTN'].includes(app.seat);
    if (before === 'raise') {
      const rr = openSize({ raised: true, raiseTo: 3, inPosition: late });
      why = chart === '3bet' ? `${hand} is one of the best hands. ${rr.why}` : chart === 'call' ? `${hand} is good enough to call the raise, but not to raise again.` : `${hand} isn't strong enough when someone has raised. Fold and save your chips.`;
    } else if (limpers) {
      const o = openSize({ limpers });
      why = chart === 'raise' ? `${hand} is strong enough to raise. ${o.why} Players who just call usually have weak hands.`
        : app.seat === 'BB' ? `${hand} isn't worth raising. Check and see the next cards for free.`
        : `${hand} isn't strong enough here. Fold it. (Small pairs and same-suit cards in a row are fine to call with in cheap, friendly games.)`;
      if (chart === 'fold' && app.seat === 'BB') action = 'Check';
      if (chart === 'raise') size = ` (${o.bb}× big blind)`;
    } else {
      const o = openSize();
      why = chart === 'raise' ? `${hand} is good enough to play from your seat (${seat.toLowerCase()}). ${o.why}` : chart === 'check' ? 'Nobody raised, so check and see the next cards for free.' : `${hand} is too weak to play from your seat (${seat.toLowerCase()}). Fold it, or check if it costs nothing.`;
      if (chart === 'raise') size = ' (3× big blind)';
    }
  } else if (toCall <= 0 && board.length >= 3 && lastBeat) {
    // Nobody has bet: bet or check, and how much.
    const outs = board.length < 5 ? countOuts(hero, board).outs : 0;
    const bp = betPlan({ equity: r.equity, ahead: lastBeat.ahead, pot: m.exact ? pot : 0, opponents: opp, board, outs });
    action = bp.action;
    why = bp.why;
    if (bp.action === 'Bet') size = m.exact ? ` ${bp.amount}` : ` ${{ 0.33: 'small', 0.5: 'medium', 0.66: 'medium-big', 0.75: 'big', 1: 'the pot' }[bp.frac]}`;
  } else {
    const a = advise({ equity: r.equity, opponents: opp, pot, toCall });
    action = a.action; why = a.why;
    if (a.action === 'Raise' && toCall > 0) {
      const rs = raiseSize(toCall, board.length >= 3 && boardTexture(board).wet);
      size = m.exact ? ' to ' + rs.amount : '';
      why = why.replace(/Raise for value \(about 3× their bet, to \d+\)\./, 'Raise for value. ' + rs.why);
    } else if (a.size && a.action === 'Raise' && m.exact) size = ' to ' + a.size;
    if (a.size && a.action === 'Bet' && m.exact) size = ' ' + a.size;
  }
  // You can't raise someone who is all in: the most you can do is call.
  if (!m.exact && betF === 2 && (action === 'Raise' || action === 'Raise again')) {
    action = 'Call'; size = '';
    why = `You win ${Math.round(r.equity * 100)}% of the time, which is plenty to call. They're all in, so calling is all you can do.`;
  }
  const cls = { Raise: 'Raise', 'Re-raise': 'Raise', Bet: 'Bet', Call: 'Call', Check: 'Check', Fold: 'Fold' }[action] || 'Call';
  const v = $('qV');
  v.className = 'vd on ' + cls;
  bar(Math.round(r.equity * 100) + '%', action + size, cls);
  v.innerHTML = `<strong>${action}${size}</strong><span>${why}</span>${notes.length ? `<small>${esc(notes.join('. '))}.</small>` : ''}`;

  const facts = [];
  facts.push(['Need to win', toCall > 0 ? Math.round((toCall / (pot + toCall || 1)) * 100) + '%' : 'free to stay']);
  if (board.length >= 3) {
    facts.push(['Your hand', CATEGORIES[evaluate([...hero, ...board]) >> 20]]);
    if (board.length < 5) {
      const o = countOuts(hero, board);
      facts.push(['Cards that help', o.outs ? `${o.outs} (${Math.round((board.length === 3 ? o.byRiver : o.nextCard) * 100)}%)` : 'none']);
    }
  } else {
    facts.push(['Your cards', plainHandShort(HAND_CLASSES[ci].name)]);
    facts.push(['Seat', (TABLES[app.tableSize].find((x) => x.id === app.seat) || { short: 'Big blind' }).short]);
  }
  $('qF').innerHTML = facts.map(([k, x]) => `<div><small>${k}</small><b>${esc(x)}</b></div>`).join('');
}

/* ---------- setup ---------- */
export function initOdds() {
  const view = $('v-odds');
  view.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.s !== undefined) { active = +b.dataset.s; drawCards(); return; }
    if (b.dataset.c !== undefined) { haptic(); place(+b.dataset.c); return; }
    if (b.dataset.p !== undefined) {
      const id = b.dataset.p;
      if (picked.has(id)) picked.delete(id); else picked.add(id);
      drawWho(); schedule(); return;
    }
    if (b.parentElement?.id === 'qPre') {
      before = b.dataset.v;
      [...b.parentElement.children].forEach((x) => x.classList.toggle('on', x === b));
      schedule(); return;
    }
  });
  $('oM').onclick = () => { others = Math.max(picked.size ? 0 : 1, others - 1); local.set('opp', others); drawWho(); schedule(); };
  $('oP').onclick = () => {
    others = Math.min(MAX_OTHERS - picked.size, others + 1);
    local.set('opp', others);
    // More than 10 at the table: switch the seat charts to big-table mode.
    if (others + picked.size + 1 > 10 && app.tableSize !== 20) {
      app.tableSize = 20; local.set('size', 20); emit('tableSize');
      toast('Big table: starting-hand advice switched to 11–20 players.');
    }
    drawWho(); schedule();
  };
  $('qStyle').onchange = () => { local.set('style', $('qStyle').value); drawSetupSummary(); schedule(); };
  $('qStyle').value = local.get('style', '40');
  $('qSeat').onchange = () => { app.seat = $('qSeat').value; local.set('seat', app.seat); emit('seat'); drawSetupSummary(); schedule(); };
  on('seat', drawSetupSummary);
  const setBet = (f) => {
    betF = f;
    $('qBetSize').querySelectorAll('button').forEach((x) => x.classList.toggle('on', +x.dataset.f === f));
  };
  $('qBetSize').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    haptic();
    setBet(+b.dataset.f);
    // The buttons replace exact chips: clear them so the two never disagree.
    $('qPot').value = $('qCall').value = '';
    $('qBetSize').classList.remove('dim');
    schedule(30);
  });
  $('qPot').oninput = $('qCall').oninput = () => {
    $('qBetSize').classList.toggle('dim', !!($('qPot').value || $('qCall').value));
    schedule(60);
  };
  $('qBack').onclick = () => {
    let i = -1;
    for (let j = 6; j >= 0; j--) if (cards[j] !== null) { i = j; break; }
    if (i < 0) return;
    cards[i] = null; active = i;
    drawCards(); emit('cards'); schedule();
  };
  $('qBar').onclick = () => $('qV').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('qNew').onclick = () => {
    cards.fill(null); active = 0;
    $('qPot').value = $('qCall').value = '';
    setBet(0);
    $('qBetSize').classList.remove('dim');
    before = 'fold';
    [...$('qPre').children].forEach((x) => x.classList.toggle('on', x.dataset.v === 'fold'));
    drawCards(); emit('cards'); schedule();
  };

  on('players', () => { drawWho(); schedule(); });
  on('ranking', () => schedule());
  on('tableSize', () => { drawSeat(); schedule(); });
  drawCards(); drawWho(); drawSeat();
  show('Tap your two cards');
}
