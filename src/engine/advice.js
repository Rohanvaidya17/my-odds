/**
 * Turn equity and the price into an action: fold, check, call, bet or raise.
 *
 * The rules are deliberately simple and transparent:
 *  - Facing a bet: call when equity beats the pot odds; raise when equity is
 *    well above both the price and your fair share of the pot.
 *  - Nothing to call: bet when you are clearly ahead of your fair share, else check.
 * "Fair share" is 1 / (players in the hand), e.g. 50% heads-up, 25% four-way.
 *
 * @param {object} o
 * @param {number} o.equity     0..1
 * @param {number} o.opponents  players still in against you
 * @param {number} o.pot        pot including any bet you face
 * @param {number} o.toCall     0 if nobody has bet
 */
export function advise({ equity, opponents, pot, toCall }) {
  const fair = 1 / (opponents + 1);
  const needed = toCall > 0 ? toCall / (pot + toCall) : 0;
  const strong = Math.min(0.9, Math.max(needed + 0.2, fair * 1.25));
  const pct = (x) => Math.round(x * 100) + '%';

  if (toCall <= 0) {
    if (equity >= strong) {
      const bet = Math.round(pot * 0.66);
      return {
        action: 'Bet', needed, strong, fair,
        size: bet || null,
        why: `You win ${pct(equity)}, well above your fair share of ${pct(fair)}. Bet for value${bet ? ` (about ⅔ pot, ${bet})` : ''}.`,
      };
    }
    return {
      action: 'Check', needed, strong, fair,
      why: `You win ${pct(equity)}, not clearly ahead of your fair share of ${pct(fair)}. Check and see what they do.`,
    };
  }

  if (equity >= strong) {
    const raiseTo = Math.round(toCall * 3);
    return {
      action: 'Raise', needed, strong, fair, size: raiseTo,
      why: `You win ${pct(equity)} and only need ${pct(needed)}. Raise for value (about 3× their bet, to ${raiseTo}).`,
    };
  }
  if (equity >= needed) {
    return {
      action: 'Call', needed, strong, fair,
      why: `You win ${pct(equity)} and need ${pct(needed)} to call, so calling makes money over time.`,
    };
  }
  const close = needed - equity < 0.05;
  return {
    action: 'Fold', needed, strong, fair, close,
    why: close
      ? `Close: you win ${pct(equity)} but need ${pct(needed)}. Call only if you expect to win more on later streets.`
      : `You win ${pct(equity)} but need ${pct(needed)}. The price is too high.`,
  };
}
