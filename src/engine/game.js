// No-limit Texas Hold'em table: blinds, betting rounds, all-ins, side pots,
// showdown, and bots with different personalities. Pure logic, no DOM.

import { evaluate } from './evaluator.js';
import { CATEGORIES } from './cards.js';
import { createEquityRun } from './equity.js';
import { topPercentRange } from './ranges.js';
import { classIndexOf } from './positions.js';

export const BOT_STYLES = {
  shark: { label: 'Picky, bets big', pct: 18, aggr: 0.75, bluff: 0.12, sticky: 0 },
  rock: { label: 'Picky, rarely bets', pct: 12, aggr: 0.2, bluff: 0.02, sticky: 0.04 },
  maniac: { label: 'Plays lots, bets lots', pct: 55, aggr: 0.8, bluff: 0.3, sticky: -0.04 },
  station: { label: 'Calls almost everything', pct: 50, aggr: 0.15, bluff: 0.03, sticky: -0.1 },
  regular: { label: 'Solid player', pct: 28, aggr: 0.5, bluff: 0.08, sticky: 0 },
};

const STREETS = ['preflop', 'flop', 'turn', 'river'];

export function createGame({ players, sb = 5, bb = 10, rnd = Math.random }) {
  return {
    players: players.map((p, i) => ({
      id: i, name: p.name, style: p.style || null, isBot: !!p.style, chips: p.chips,
      cards: [], bet: 0, total: 0, inHand: false, folded: true, allIn: false, acted: false, last: '',
    })),
    sb, bb, rnd, button: -1, board: [], deck: [], street: 'idle',
    toAct: -1, currentBet: 0, minRaise: bb, handNo: 0, log: [], result: null,
  };
}

const live = (p) => p.inHand && !p.folded;
const canAct = (p) => p.inHand && !p.folded && !p.allIn;
export const pot = (g) => g.players.reduce((s, p) => s + p.total, 0);

function nextIdx(g, i, pred) {
  const n = g.players.length;
  for (let k = 1; k <= n; k++) {
    const j = (i + k) % n;
    if (pred(g.players[j])) return j;
  }
  return -1;
}

function put(g, p, amount) {
  const a = Math.min(amount, p.chips);
  p.chips -= a; p.bet += a; p.total += a;
  if (p.chips === 0) p.allIn = true;
  return a;
}

function say(g, text) { g.log.push(text); if (g.log.length > 60) g.log.shift(); }

export function startHand(g) {
  const seated = g.players.filter((p) => p.chips > 0);
  if (seated.length < 2) return false;
  g.handNo++;
  g.result = null;
  g.board = [];
  g.button = nextIdx(g, g.button < 0 ? g.players.length - 1 : g.button, (p) => p.chips > 0);
  // Fresh shuffle every hand.
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = (g.rnd() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; }
  g.deck = d;
  for (const p of g.players) {
    Object.assign(p, { cards: [], bet: 0, total: 0, inHand: p.chips > 0, folded: p.chips <= 0, allIn: false, acted: false, last: '' });
  }
  for (const p of g.players) if (p.inHand) p.cards = [g.deck.pop(), g.deck.pop()];

  const headsUp = seated.length === 2;
  const sbI = headsUp ? g.button : nextIdx(g, g.button, (p) => p.inHand);
  const bbI = nextIdx(g, sbI, (p) => p.inHand);
  put(g, g.players[sbI], g.sb); g.players[sbI].last = `Small blind ${g.sb}`;
  put(g, g.players[bbI], g.bb); g.players[bbI].last = `Big blind ${g.bb}`;
  g.sbI = sbI; g.bbI = bbI;
  g.currentBet = Math.max(g.players[sbI].bet, g.players[bbI].bet);
  g.minRaise = g.bb;
  g.street = 'preflop';
  say(g, `Hand ${g.handNo}: ${g.players[g.button].name} has the button.`);
  g.toAct = nextIdx(g, bbI, canAct);
  if (g.toAct < 0 || roundDone(g)) advance(g);
  return true;
}

export function legal(g, i) {
  const p = g.players[i];
  const toCall = Math.min(g.currentBet - p.bet, p.chips);
  const maxTo = p.bet + p.chips;
  const minTo = Math.min(g.currentBet + g.minRaise, maxTo);
  return { toCall, canCheck: toCall === 0, canRaise: maxTo > g.currentBet, minTo, maxTo, pot: pot(g) };
}

function roundDone(g) {
  const actors = g.players.filter(canAct);
  if (actors.length === 0) return true;
  if (actors.length === 1 && actors[0].bet >= g.currentBet) {
    // One player left with chips and nobody to bet against.
    return g.players.filter(live).length > 1 ? actors[0].acted || actors[0].bet >= g.currentBet : true;
  }
  return actors.every((p) => p.acted && p.bet === g.currentBet);
}

export function act(g, i, a) {
  if (g.street === 'done' || i !== g.toAct) return false;
  const p = g.players[i];
  const L = legal(g, i);
  if (a.type === 'fold') { p.folded = true; p.last = 'Fold'; }
  else if (a.type === 'check' && L.canCheck) { p.last = 'Check'; }
  else if (a.type === 'call' || (a.type === 'check' && !L.canCheck)) {
    if (L.toCall === 0) p.last = 'Check';
    else { put(g, p, L.toCall); p.last = p.allIn ? `All in ${p.bet}` : `Call ${p.bet}`; }
  } else if (a.type === 'raise' && L.canRaise) {
    const to = Math.max(L.minTo, Math.min(L.maxTo, Math.round(a.to)));
    const wasBet = g.currentBet;
    put(g, p, to - p.bet);
    if (p.bet > wasBet) {
      if (p.bet - wasBet >= g.minRaise) g.minRaise = p.bet - wasBet;
      g.currentBet = p.bet;
      for (const q of g.players) if (q !== p && canAct(q)) q.acted = false;
    }
    p.last = p.allIn ? `All in ${p.bet}` : wasBet === 0 ? `Bet ${p.bet}` : `Raise to ${p.bet}`;
  } else return false;
  p.acted = true;
  say(g, `${p.name}: ${p.last}`);

  if (g.players.filter(live).length === 1) return finishFold(g);
  if (roundDone(g)) advance(g);
  else g.toAct = nextIdx(g, i, canAct);
  return true;
}

function advance(g) {
  // Move to the next street (or several, if nobody can bet any more).
  for (;;) {
    for (const p of g.players) { p.bet = 0; p.acted = false; if (live(p) && !p.allIn) p.last = ''; }
    g.currentBet = 0; g.minRaise = g.bb;
    const si = STREETS.indexOf(g.street);
    if (si === 3) return showdown(g);
    g.street = STREETS[si + 1];
    const add = g.street === 'flop' ? 3 : 1;
    for (let k = 0; k < add; k++) g.board.push(g.deck.pop());
    g.toAct = nextIdx(g, g.button, canAct);
    if (g.players.filter(canAct).length >= 2 && g.toAct >= 0) return;
    // Everyone is all in (or one player has chips left): deal it out.
  }
}

function finishFold(g) {
  const w = g.players.find(live);
  const amount = pot(g);
  w.chips += amount;
  g.result = { winners: [{ id: w.id, amount, hand: null }], showdown: false, pot: amount };
  say(g, `${w.name} wins ${amount}.`);
  g.street = 'done'; g.toAct = -1;
  return true;
}

function showdown(g) {
  g.street = 'showdown';
  const contenders = g.players.filter(live);
  const scores = new Map(contenders.map((p) => [p.id, evaluate([...p.cards, ...g.board])]));
  const levels = [...new Set(contenders.map((p) => p.total))].sort((a, b) => a - b);
  const won = new Map();
  let prev = 0, carry = 0;
  levels.forEach((L, li) => {
    let amount = carry;
    for (const p of g.players) amount += Math.min(p.total, L) - Math.min(p.total, prev);
    if (li === levels.length - 1) for (const p of g.players) amount += Math.max(0, p.total - L); // folded over-contributions
    carry = 0;
    const eligible = contenders.filter((p) => p.total >= L);
    const best = Math.max(...eligible.map((p) => scores.get(p.id)));
    const winners = eligible.filter((p) => scores.get(p.id) === best);
    const share = Math.floor(amount / winners.length);
    let rem = amount - share * winners.length;
    // Odd chips go to the first winner left of the button.
    const order = [...winners].sort((a, b) => ((a.id - g.button + 64) % g.players.length) - ((b.id - g.button + 64) % g.players.length));
    for (const w of order) {
      const add = share + (rem > 0 ? 1 : 0); if (rem > 0) rem--;
      w.chips += add;
      won.set(w.id, (won.get(w.id) || 0) + add);
    }
    prev = L;
  });
  const winners = [...won.entries()].map(([id, amount]) => ({ id, amount, hand: CATEGORIES[scores.get(id) >> 20] }));
  g.result = { winners, showdown: true, pot: winners.reduce((s, w) => s + w.amount, 0), hands: Object.fromEntries([...scores].map(([id, s]) => [id, CATEGORIES[s >> 20]])) };
  for (const w of winners) say(g, `${g.players[w.id].name} wins ${w.amount} with ${w.hand.toLowerCase()}.`);
  g.street = 'done'; g.toAct = -1;
  return true;
}

/* ---------- bots ---------- */

/**
 * Decide a bot's action. ctx.score is the 169-hand playability ranking.
 * Bots play a range by personality before the flop, and use a quick equity
 * estimate plus pot odds after it.
 */
export function botAction(g, i, ctx) {
  const p = g.players[i];
  const st = BOT_STYLES[p.style] || BOT_STYLES.regular;
  const L = legal(g, i);
  const rnd = g.rnd;
  const potNow = L.pot;
  const raiseTo = (to) => ({ type: 'raise', to: Math.max(L.minTo, Math.min(L.maxTo, Math.round(to))) });
  const passive = () => (L.canCheck ? { type: 'check' } : { type: 'fold' });

  if (g.street === 'preflop') {
    const ci = classIndexOf(p.cards[0], p.cards[1]);
    ctx.sets ||= {};
    const inTop = (pct) => (ctx.sets[pct] ||= topPercentRange(ctx.score, pct).classes).has(ci);
    const raised = g.currentBet > g.bb;
    if (!raised) {
      if (inTop(st.pct)) {
        if (rnd() < st.aggr && L.canRaise) {
          const limpers = g.players.filter((q) => q !== p && live(q) && q.bet === g.bb && q.id !== g.bbI).length;
          return raiseTo(g.bb * (3 + limpers));
        }
        return { type: 'call' };
      }
      if (L.canCheck) return { type: 'check' };
      return rnd() < st.bluff / 2 ? { type: 'call' } : { type: 'fold' };
    }
    // Facing a raise.
    const cost = L.toCall / Math.max(1, p.chips + p.bet);
    if (inTop(Math.max(3, st.pct / 5)) && L.canRaise && rnd() < 0.4 + st.aggr / 2) return raiseTo(g.currentBet * 3);
    if (inTop(Math.max(6, st.pct * 0.55)) && cost < 0.35) return { type: 'call' };
    if (inTop(st.pct) && cost < 0.08 && st.sticky < 0) return { type: 'call' };
    return passive();
  }

  // After the flop: estimate equity against the players still in.
  const others = g.players.filter((q) => q !== p && live(q)).length;
  const eq = createEquityRun({ hero: p.cards, board: g.board, opponents: Math.min(4, others), random: rnd }).step(ctx.sims || 300).equity;
  const strong = Math.min(0.9, 1.6 / (others + 1));
  if (L.canCheck) {
    if (eq >= strong && rnd() < 0.4 + st.aggr * 0.6 && L.canRaise) return raiseTo(potNow * (0.5 + rnd() * 0.25));
    if (rnd() < st.bluff && others <= 2 && L.canRaise) return raiseTo(potNow * 0.5);
    return { type: 'check' };
  }
  const need = L.toCall / (potNow + L.toCall);
  if (eq >= Math.max(strong, need + 0.25) && L.canRaise && rnd() < st.aggr) return raiseTo(g.currentBet * 3);
  if (eq + 0.02 >= need + st.sticky) return { type: 'call' };
  if (rnd() < st.bluff / 3 && L.canRaise && others === 1) return raiseTo(g.currentBet * 2.5);
  return { type: 'fold' };
}

export const handName = (p, board) => CATEGORIES[evaluate([...p.cards, ...board]) >> 20];

