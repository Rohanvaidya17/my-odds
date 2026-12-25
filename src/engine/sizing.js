// How much to bet: board texture, a bet-or-check plan with a size, and
// preflop raise sizes. These follow widely taught principles:
//  - bet bigger when draws are possible (make them pay), smaller on dry boards
//  - bet when worse hands can call or better hands can fold; check medium hands
//  - semi-bluff strong draws; bluff and thin-value less into several players
//  - preflop: raise to about 3 big blinds, plus 1 for each limper

/**
 * @param {number[]} board 3-5 cards
 * @returns {{paired:boolean, flushDraw:boolean, flushPossible:boolean,
 *   straightDraw:boolean, straightPossible:boolean, wet:boolean, label:string, notes:string[]}}
 */
export function boardTexture(board) {
  const suits = [0, 0, 0, 0];
  const ranks = new Set();
  let paired = false;
  for (const c of board) {
    suits[c & 3]++;
    const r = c >> 2;
    if (ranks.has(r)) paired = true;
    ranks.add(r);
  }
  const maxSuit = Math.max(...suits);
  // Ranks as positions 0..13 where the ace counts low (0) and high (13).
  const pos = new Set();
  for (const r of ranks) { pos.add(r + 1); if (r === 12) pos.add(0); }
  const inWindow = (w) => { // most board ranks inside any w-rank window
    let best = 0;
    for (let lo = 0; lo <= 14 - w; lo++) {
      let n = 0;
      for (let k = lo; k < lo + w; k++) if (pos.has(k)) n++;
      best = Math.max(best, n);
    }
    return best;
  };
  const most = inWindow(5);   // 3 ranks in 5 = a straight is possible
  const close = inWindow(4);  // 2 ranks in 4 = open-ended or gutshot draws are common
  const river = board.length === 5;
  const flushPossible = maxSuit >= 3;
  const flushDraw = !river && maxSuit === 2;
  const straightPossible = most >= 3;
  const straightDraw = !river && close >= 2;
  const notes = [];
  if (flushPossible) notes.push(maxSuit >= 4 ? 'four cards share a suit' : 'someone could have a flush');
  else if (flushDraw) notes.push('someone could be chasing a flush');
  if (straightPossible) notes.push('someone could have a straight');
  else if (straightDraw) notes.push('someone could be chasing a straight');
  if (paired) notes.push('the board has a pair');
  const score = (flushPossible ? 2 : flushDraw ? 1 : 0) + (straightPossible ? 2 : straightDraw ? 1 : 0);
  const wet = score >= 2;
  const label = score >= 3 ? 'very wet' : wet ? 'wet' : score === 1 ? 'fairly dry' : 'dry';
  return { paired, flushDraw, flushPossible, straightDraw, straightPossible, wet, label, notes };
}

const FRAC_LABEL = { 0.33: 'small, about a third of the pot', 0.5: 'medium, about half the pot', 0.66: 'about two-thirds of the pot', 0.75: 'big, about three-quarters of the pot', 1: 'the size of the pot' };

/**
 * Bet or check when nobody has bet yet, and how much.
 * @param {object} o
 * @param {number} o.equity   0..1, your chance to win at showdown
 * @param {number} o.ahead    0..1, share of their range you beat right now
 * @param {number} o.pot      pot before your bet
 * @param {number} o.opponents
 * @param {number[]} o.board
 * @param {number} [o.outs]   cards that improve you (flop/turn)
 * @returns {{action:'Bet'|'Check', frac:number|null, amount:number|null, kind:string, why:string, texture:object}}
 */
export function betPlan({ equity, ahead, pot, opponents, board, outs = 0 }) {
  const tex = boardTexture(board);
  const river = board.length === 5;
  const multi = opponents >= 3;
  const p = (x) => Math.round(x * 100) + '%';
  const texNote = tex.notes.length ? ` On this board ${tex.notes.join(', ')}.` : '';
  const out = (frac, kind, why) => ({
    action: 'Bet', frac, amount: Math.max(1, Math.round(pot * frac)), kind, texture: tex,
    why: `${why} Bet ${FRAC_LABEL[frac]}${pot ? ` (${Math.max(1, Math.round(pot * frac))} chips)` : ''}.`,
  });
  const check = (kind, why) => ({ action: 'Check', frac: null, amount: null, kind, texture: tex, why });

  // Strong hand: bet for value.
  const strongAhead = multi ? 0.82 : 0.72;
  if ((ahead >= strongAhead && equity >= (multi ? 0.5 : 0.6)) || (!multi && equity >= 0.65 && ahead >= 0.5)) {
    if (river) {
      return ahead >= 0.92
        ? out(0.75, 'value', `You beat ${p(ahead)} of their hands and there are no cards to come: bet big to get paid.`)
        : out(0.5, 'value', `You beat ${p(ahead)} of their hands. A medium bet gets called by worse hands.`);
    }
    if (tex.wet) return out(0.75, 'value', `You beat ${p(ahead)} of their hands.${texNote} Bet big so anyone chasing a flush or straight pays for it.`);
    if (ahead >= 0.92 && !multi) return out(0.33, 'value', `You're far ahead (you beat ${p(ahead)} of their hands) and few hands can call a big bet here. Bet small to keep them in.`);
    return out(0.5, 'value', `You beat ${p(ahead)} of their hands.`);
  }

  // Strong draw: semi-bluff (win now if they fold, or hit later).
  if (!river && ahead < 0.5 && outs >= 8 && equity >= 0.3 && opponents <= 2) {
    return out(0.5, 'semi-bluff', `You're behind now, but ${outs} cards can make your hand (${p(equity)} to win). Betting can win the pot right away, and you can still hit.`);
  }

  // Thin value / protection heads-up.
  if (!multi && opponents === 1 && ahead >= 0.6 && equity >= 0.5) {
    return out(0.33, 'thin value', `You beat ${p(ahead)} of their hands, but better hands would call a big bet. A small bet gets paid by worse hands.`);
  }

  if (ahead >= 0.45 && equity >= 0.35) {
    return check('pot control', `Your hand is just okay: you beat ${p(ahead)} of their hands. Check and keep the pot small, because a bet mostly gets called by better hands.${multi ? ' With several players in, someone often has you beaten.' : ''}`);
  }
  if (river) return check('give up', `You beat only ${p(ahead)} of their hands with no cards to come. Check, and fold to a big bet unless the price is very good.`);
  return check('give up', `You're behind (you win ${p(equity)} of the time). Check, and see the next card for free if everyone checks.`);
}

/** Preflop raise size in big blinds. */
export function openSize({ limpers = 0, raised = false, inPosition = true, raiseTo = 3 } = {}) {
  if (raised) return { bb: Math.round(raiseTo * (inPosition ? 3 : 4)), why: `Raise again to about ${inPosition ? 3 : 4} times their raise${inPosition ? '' : ' (bigger, because you act before them after the flop)'}.` };
  const bb = 3 + limpers;
  return { bb, why: limpers ? `Raise to about ${bb} times the big blind: 3 times, plus 1 more for each player who just called.` : 'Raise to about 3 times the big blind.' };
}

/** Raise size when facing a bet after the flop. */
export function raiseSize(bet, wet) {
  const x = wet ? 3.5 : 3;
  return { amount: Math.round(bet * x), why: `Raise to about ${x === 3 ? '3' : '3½'} times their bet${wet ? '. Flushes or straights could come, so make them pay to chase' : ''}.` };
}
