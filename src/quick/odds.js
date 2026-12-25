import {
  RANKS, SUIT_SYMBOLS, CATEGORIES, HAND_CLASSES, TABLES,
  evaluate, createEquityRun, countOuts, advise, openChart, vsRaiseChart, classIndexOf,
  rangeBreakdown, ALL_COMBOS, PLURAL, betPlan, openSize, raiseSize, boardTexture,
  flopOdds, nextCardOdds, SUIT_SYMBOLS as SYM,
} from '../engine/index.js';
import { cardFace } from '../ui/cardFace.js';
import { $, esc, app, local, on, emit, styleOf, aggrOf, haptic } from './app.js';
import { data } from './store.js';
import { rangeFor, getScore } from './ranking.js';

const SIMS = 30000, CHUNK = 6000;
const cards = app.cards;
let active = 0;
let others = local.get('opp', 1);
let before = 'fold'; // preflop: 'fold' | 'limp1' | 'limp2' | 'raise'
let lastBeat = null; // rangeBreakdown for the current board
const picked = new Set(); // player ids in this hand

const ACT = { raise: 'Raise', fold: 'Fold', call: 'Call', '3bet': 'Re-raise', check: 'Check' };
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
  $('preBox').hidden = cards.slice(2).some((c) => c !== null);
}

function drawWho() {
  for (const id of [...picked]) if (!data.players.some((p) => p.id === id)) picked.delete(id);
  const ps = [...data.players].sort((a, b) => a.name.localeCompare(b.name));
  $('qWho').innerHTML = ps.length
    ? ps.map((p) => `<button data-p="${esc(p.id)}" class="${picked.has(p.id) ? 'on' : ''}" aria-pressed="${picked.has(p.id)}">${esc(p.name)}<small>${styleOf(p).short} · ${aggrOf(p).label.toLowerCase()}</small></button>`).join('')
    : '<span class="hint">Add the people you play with under Players, then tap them here.</span>';
  $('oLab').textContent = picked.size ? 'Others in the hand' : 'Opponents';
  $('styleLab').textContent = picked.size ? 'Others play' : 'They play';
  $('oN').textContent = others;
  $('styleBox').hidden = picked.size > 0 && others === 0;
  drawSetupSummary();
}

function drawSetupSummary() {
  const names = [...picked].map((id) => data.players.find((p) => p.id === id)?.name).filter(Boolean);
  const n = names.length + others;
  const style = $('qStyle').selectedOptions[0]?.textContent.replace(/ \(.*\)/, '').toLowerCase() || 'normal';
  const who = names.length ? names.join(', ') + (others ? ` + ${others} more` : '') : `${n} opponent${n === 1 ? '' : 's'}, ${style}`;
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
  const toCall = +$('qCall').value || 0;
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
    if (done < SIMS) setTimeout(step, 0);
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
    const shown = g.hands.slice(0, 6).join(' ');
    const more = g.hands.length > 6 ? ` +${g.hands.length - 6}` : '';
    return `<div class="grp"><span>${cap(PLURAL[g.category] || g.category)}</span><code>${shown}${more}</code><em>${p(g.combos / (b.total || 1))}</em></div>`;
  }).join('');
  box.innerHTML = `<div class="head">Right now you're ahead of <b>${p(b.ahead)}</b> of ${who} likely hands${pctRange < 100 ? ` (top ${pctRange}%)` : ''}.</div>
    <div class="barx" aria-hidden="true"><i class="a" style="width:${b.ahead * 100}%"></i><i class="t" style="width:${b.tie * 100}%"></i><i class="b" style="width:${b.behind * 100}%"></i></div>
    ${b.beatenBy.length ? `<span class="fine" style="margin:0">Hands that beat you now${board.length < 5 ? ' (more cards can change this)' : ''}:</span>${groups}` : '<span class="fine" style="margin:0">Nothing they play beats you right now.</span>'}`;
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
    box.innerHTML = `<div class="head">On the flop, you'll hit…</div>${flopMemo.v.rows.map((r) => row(r.label, r.p)).join('')}
      <span class="fine" style="margin:0">Counted over all ${flopMemo.v.flops.toLocaleString()} possible flops.</span>`;
  } else if (board.length < 5) {
    const n = nextCardOdds(hero, board);
    box.innerHTML = `<div class="head">The next card…</div>${row('Helps your hand', n.improve)}${row('Pairs the board', n.pairsBoard)}${row('Is an overcard to the board', n.overcard)}${n.flushOnBoard ? row('Puts 3 of a suit on board', n.flushOnBoard) : ''}
      <div class="suits">${n.bySuit.map((x, s) => `<span style="color:${s === 1 || s === 2 ? '#ff8a80' : 'inherit'}">${SYM[s]} ${Math.round(x * 100)}%</span>`).join('')}</div>
      <span class="fine" style="margin:0">Out of the ${n.unseen} cards you can't see.</span>`;
  } else { box.hidden = true; return; }
  box.insertAdjacentHTML('beforeend', '<span class="fine" style="margin:0">Every hand is a fresh shuffle, so earlier hands don\'t change these odds. Only the cards you can see right now do.</span>');
  box.hidden = false;
}

function render(hero, board, r, opp, pending, notes) {
  const pot = +$('qPot').value || 0, toCall = +$('qCall').value || 0;
  $('qEq').textContent = Math.round(r.equity * 100) + '%';
  $('qEqL').textContent = `to win vs ${opp} opponent${opp > 1 ? 's' : ''}${pending ? ' (ranking hands…)' : ''}`;

  let action, why, size = '';
  const ci = classIndexOf(hero[0], hero[1]);
  const chart = !board.length ? chartAction(ci, app.seat, before) : null;
  if (chart) {
    action = ACT[chart];
    const hand = HAND_CLASSES[ci].name, seat = seatName(app.seat);
    const limpers = before === 'limp1' ? 1 : before === 'limp2' ? 2 : 0;
    const late = ['CO', 'BTN'].includes(app.seat);
    if (before === 'raise') {
      const rr = openSize({ raised: true, raiseTo: 3, inPosition: late });
      why = chart === '3bet' ? `${hand} is strong enough to re-raise. ${rr.why}` : chart === 'call' ? `${hand} is good enough to call a raise, not to re-raise.` : `${hand} is too weak to continue against a raise.`;
    } else if (limpers) {
      const o = openSize({ limpers });
      why = chart === 'raise' ? `${hand} is strong enough to raise over the limp${limpers > 1 ? 's' : ''}. ${o.why} Limpers usually have weak hands, so punish them.`
        : app.seat === 'BB' ? `${hand} isn't worth raising over the limp${limpers > 1 ? 's' : ''}. Check and see the flop for free.`
        : `${hand} isn't strong enough to raise over limpers. Fold. Limping behind with it loses money over time, except with small pairs and suited connectors in cheap games.`;
      if (chart === 'fold' && app.seat === 'BB') action = 'Check';
      if (chart === 'raise') size = ` to ${o.bb} BB`;
    } else {
      const o = openSize();
      why = chart === 'raise' ? `${hand} is in your opening range from this seat (${seat}). ${o.why}` : chart === 'check' ? 'Nobody raised, so check and see the flop for free.' : `${hand} is outside your opening range from this seat (${seat}). Fold, or check if it's free.`;
      if (chart === 'raise') size = ' to 3 BB';
    }
  } else if (toCall <= 0 && board.length >= 3 && lastBeat) {
    // Nobody has bet: bet or check, and how much.
    const outs = board.length < 5 ? countOuts(hero, board).outs : 0;
    const bp = betPlan({ equity: r.equity, ahead: lastBeat.ahead, pot, opponents: opp, board, outs });
    action = bp.action;
    why = bp.why + (pot ? '' : ' Enter the pot to see the amount.');
    if (bp.action === 'Bet') size = pot ? ` ${bp.amount}` : ` ${{ 0.33: '⅓', 0.5: '½', 0.66: '⅔', 0.75: '¾', 1: 'pot' }[bp.frac]}${bp.frac === 1 ? '' : ' pot'}`;
  } else {
    const a = advise({ equity: r.equity, opponents: opp, pot, toCall });
    action = a.action; why = a.why;
    if (a.action === 'Raise' && toCall > 0) {
      const rs = raiseSize(toCall, board.length >= 3 && boardTexture(board).wet);
      size = ' to ' + rs.amount;
      why = why.replace(/Raise for value \(about 3× their bet, to \d+\)\./, 'Raise for value. ' + rs.why);
    } else if (a.size && a.action === 'Raise') size = ' to ' + a.size;
    if (a.size && a.action === 'Bet') size = ' ' + a.size;
  }
  const cls = { Raise: 'Raise', 'Re-raise': 'Raise', Bet: 'Bet', Call: 'Call', Check: 'Check', Fold: 'Fold' }[action] || 'Call';
  const v = $('qV');
  v.className = 'vd on ' + cls;
  bar(Math.round(r.equity * 100) + '%', action + size, cls);
  v.innerHTML = `<strong>${action}${size}</strong><span>${why}</span>${notes.length ? `<small>${esc(notes.join('. '))}.</small>` : ''}`;

  const facts = [];
  facts.push(['You need', toCall > 0 ? Math.round((toCall / (pot + toCall || 1)) * 100) + '%' : 'free']);
  if (board.length >= 3) {
    facts.push(['You have', CATEGORIES[evaluate([...hero, ...board]) >> 20]]);
    if (board.length < 5) {
      const o = countOuts(hero, board);
      facts.push(['Outs', o.outs ? `${o.outs} · ${Math.round((board.length === 3 ? o.byRiver : o.nextCard) * 100)}%` : 'none']);
    }
  } else {
    facts.push(['Hand', HAND_CLASSES[ci].name]);
    facts.push(['Seat', app.seat]);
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
  $('oP').onclick = () => { others = Math.min(9 - picked.size, others + 1); local.set('opp', others); drawWho(); schedule(); };
  $('qStyle').onchange = () => { local.set('style', $('qStyle').value); drawSetupSummary(); schedule(); };
  $('qStyle').value = local.get('style', '40');
  $('qSeat').onchange = () => { app.seat = $('qSeat').value; local.set('seat', app.seat); emit('seat'); drawSetupSummary(); schedule(); };
  on('seat', drawSetupSummary);
  let basePot = null; // pot before their bet, when a "They bet" chip is used
  $('qPot').oninput = () => { basePot = null; schedule(60); };
  $('qCall').oninput = () => { basePot = null; schedule(60); };
  $('qBetChips').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    haptic();
    const f = +b.dataset.f;
    if (basePot === null) basePot = Math.max(0, (+$('qPot').value || 0) - (+$('qCall').value || 0));
    if (!basePot) { $('qPot').focus(); $('qPot').placeholder = 'Enter the pot first'; return; }
    const bet = Math.round(basePot * f);
    $('qPot').value = basePot + bet;
    $('qCall').value = bet || '';
    $('qBetChips').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b && f > 0));
    schedule(30);
  });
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
    basePot = null;
    $('qBetChips').querySelectorAll('button').forEach((x) => x.classList.remove('on'));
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
