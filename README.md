# Poker edge

A Texas Hold'em study tool that runs in the browser: equity calculator, pot odds and bet sizing, outs counter, and a simulated 169-hand preflop chart. Every number is computed live by a 7-card hand evaluator and Monte Carlo simulation, with no hardcoded tables.

## Run it

```bash
npm install
npm run dev       # http://localhost:5173 with hot reload
npm test          # engine tests (Node 20+)
npm run build     # static site in dist/, deploy anywhere
```

`dist/` is plain static files, so it deploys as-is to GitHub Pages, Netlify, Vercel or Cloudflare Pages.

## My odds (phone app)

`quick.html` is a phone-first app with five tabs and a built-in tour (shown on first open; the ? button reopens it for the current tab):

- **Odds:** tap your cards and the board and get your win % and a suggestion. Before the flop it comes from the seat charts; after the flop, from equity and pot odds. Pick saved players under "In the hand" and each one is simulated with their own range. A bet from a passive player is read as strong, and one from an aggressive player as wider.
- **Players:** private notes on regulars: which hands they play (any, loose, normal, tight or very tight), how they bet, and free-text notes.
- **Preflop:** open-raise charts for every seat at a 9-handed or 6-max table, plus a chart for facing a raise.
- **Bet sizing:** when nobody has bet, the Odds tab says bet or check and how much, based on how far ahead you are, the board texture (wet or dry) and the number of players. Preflop it sizes raises over limpers (3 BB + 1 per limper) and re-raises; facing a bet it sizes raises (3× on dry boards, 3.5× on wet).
- **Play bots:** a full no-limit Hold'em game against six bots with different styles (tight-aggressive, calling station, maniac, rock, regulars). A coach shows your equity, the suggested move with a one-tap "Do it", and what the next card might bring; after each hand it reviews where you differed from the coach. Side pots and all-ins are handled.
- **What's coming:** before the flop, exact odds of flopping a pair, set, flush draw and more with your hand (all 19,600 flops); after it, the chance the next card helps you, pairs the board, or lands in each suit.
- **Learn:** practice spots from home cash games (preflop by seat, facing bets after the flop, and bet-sizing drills), plus 12 short lessons, each with one idea, an example and a check question. You pick fold, call or raise; it scores you, tracks your streak and explains the right play.
- **Who's beating you:** after the flop, the Odds tab shows which of an opponent's likely hands are ahead of you right now, and what share of their range you beat.
- **Sessions:** live session tracking with rebuys, a stack check against your stop-loss, past sessions, bankroll stats and a graph.

Run locally, the app saves to the browser's localStorage. Published as a Claude artifact, it saves to the viewer's private area of the artifact database (`data/users/<id>/…`), which only that viewer can read, and syncs across devices. See `src/quick/store.js`.

## Production notes

- **Instant start:** the 169-hand ranking (used for opponent ranges, seat charts and practice) is precomputed by `npm run gen:ranking` into `src/engine/ranking-data.js` (100k heads-up + 40k four-way deals per hand, seeded), so phones do no warm-up and all get identical charts.
- **Updates:** the service worker checks for a new version whenever the app comes to the foreground and shows an "Update" prompt.
- **Errors:** any unexpected error shows a "Something went wrong, Reload" prompt instead of failing silently.
- **Security:** `vercel.json` sets a strict Content Security Policy and other security headers; the app loads nothing from other sites.
- **CI:** `.github/workflows/ci.yml` runs the tests and a production build on every push.
- **Privacy:** no analytics, ads or accounts. Data lives in the browser (or the viewer's private Claude storage in the artifact version).

## Install it on your phone

My odds is a Progressive Web App: once it's hosted on an HTTPS address you can add it to your home screen, and it opens full-screen with its own icon and works with no signal.

1. **Host it** (free). Either:
   - **GitHub Pages:** push this folder to a GitHub repo, then in the repo go to Settings → Pages → Source: *GitHub Actions*. The included workflow (`.github/workflows/deploy.yml`) tests, builds and publishes on every push to `main`. Your app is at `https://<you>.github.io/<repo>/quick.html`.
   - **Netlify:** run `npm run build`, then drag the `dist` folder onto https://app.netlify.com/drop.
2. **Install it.** Open `…/quick.html` on your phone, then:
   - **iPhone (Safari):** Share → *Add to Home Screen*.
   - **Android (Chrome):** ⋮ menu → *Install app* (or *Add to Home screen*).
3. Open it once while online so it can save itself for offline use.

Installed this way, your data stays on your phone. Use **Sessions → Back up or move your data** to save a backup file and to move to a new phone. (The Claude artifact version syncs to your Claude account instead.)

`npm run dev -- --host` lets you try it on your phone over Wi-Fi, but offline mode and installing need HTTPS, so use a hosted copy for real use.

## Layout

```
index.html            page markup
src/
  styles.css
  main.js             wires everything together, sets the starting spot
  engine/             pure poker logic, no DOM (runs in Node or the browser)
    cards.js          card encoding: int 0..51, rank = c >> 2, suit = c & 3
    evaluator.js      evaluate(cards) -> score; higher wins, score >> 20 = category
    equity.js         createEquityRun({hero, board, opponents, villainMode, ...})
    odds.js           potOdds, betMath, countOuts
    ranges.js         HAND_CLASSES (169 hands) and topPercentRange
    preflop.js        classEquity for the chart
    positions.js      seat opening ranges, vs-raise chart, playability ranking
    advice.js         fold / check / call / bet / raise from equity and price
    breakdown.js      who's beating you: your hand vs every combo in a range
    practice.js       practice spot generator and grading
    sizing.js         board texture, bet-or-check plan with size, raise sizes
    nextcards.js      exact flop and next-card probabilities
    game.js           Hold'em table: blinds, betting, side pots, showdown, bots
    index.js          re-exports everything
  ui/                 one module per section of the page
    state.js          table slots + change notifier
    table.js          card slots and the deck picker
    calc.js           runs the simulation in chunks and renders results
    odds.js  outs.js  chart.js
  quick.js            phone app entry (routes between tabs)
  pwa.js              bundled fonts, service worker registration
  sw-template.js      offline cache; vite.config.js fills in the file list
public/               manifest.webmanifest and app icons
  quick/              phone app: app.js (shared), store.js (storage), ranking.js,
                      odds.js, players.js, preflop.js, train.js, play.js, lessons.js, sessions.js, backup.js
test/                 node:test suites for the engine
```

## How the engine works

**Evaluator:** counts cards per rank and per suit and builds rank bitmasks, then checks categories from best to worst. Straights are found by sliding a 5-bit window over the rank mask. The score packs the category into bits 20+ and the tiebreak ranks into 4-bit slots below, so you compare two hands with a plain `>`.

**Equity:** each iteration deals the missing board cards and opponent hands from the unseen cards, scores everyone, and credits the hero 1 for a win or 1/n for an n-way split. Cards are drawn by rejection sampling against a per-iteration stamp array, so nothing is reshuffled. A range opponent is dealt first, so card removal is handled correctly. At 40,000 runs the result is within about ±0.5%.

**Ranges:** "top X%" sorts the 169 hand classes by their simulated heads-up equity against a random hand and takes classes until X% of the 1,326 combos are covered.

## Using the engine from Node

```js
import { equity, parseCards } from './src/engine/index.js';

const r = equity({
  hero: parseCards('AhKh'),
  board: parseCards('Qh 7h 2c'),
  opponents: 2,
}, 50000);
console.log(r.equity, r.win, r.tie);
```

## Ideas for next steps

- Move the simulation into a Web Worker so long runs never block the page.
- Hand-history trainer: deal random spots and score call or fold against the real EV.
- Weighted ranges (paint a range on the chart) and range-vs-range equity.
- Exact enumeration on the turn and river, where there are few enough runouts to check them all.
- Omaha support (the evaluator works for any 5–7 cards; Omaha needs the exactly-two-hole-cards rule).

## Fair play

Use this for study and review. Most real-money poker sites and live events ban odds tools and other real-time assistance during a hand.
