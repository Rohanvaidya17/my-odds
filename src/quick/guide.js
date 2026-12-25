// Built-in tutorial: a short tour on first open, and a "?" button that opens
// the page for whichever tab you're on.

import { $, local } from './app.js';

const STEPS = [
  {
    tab: null, title: 'Welcome to My odds',
    body: [
      'Your poker coach for Texas Hold\'em home games. It works out your real chances to win and tells you what to do: fold, call, or raise, and how much.',
      'This quick tour shows each tab. You can reopen it any time with the <b>?</b> button at the top.',
    ],
  },
  {
    tab: 'odds', title: 'Odds: your coach at the table',
    body: [
      '<b>Enter cards:</b> tap each card on the card keyboard, one tap per card. Your two cards go first, then the board as it\'s dealt. The bar at the top always shows your win % and the move. <b>Undo card</b> fixes a mistake, and <b>New hand</b> clears everything.',
      '<b>Set the table:</b> tap the players in the hand (from your Players notes), or use the <b>−/+</b> for unknown players and pick how they play. Choose where you sit, and before the first 3 table cards, tap what happened before your turn.',
      '<b>Did someone bet?</b> After the first 3 table cards, tap No bet, Small, Medium, Big or All in. No counting chips needed. (You can type exact chips if you want.)',
      '<b>Read the answer:</b> the big % is your chance to win. Under it is the move, with the exact amount to bet or raise and the reason why.',
      'After the flop, <b>"Right now you\'re ahead of…"</b> shows which of their likely hands beat you, and <b>"The next card…"</b> gives the odds for what comes next.',
    ],
  },
  {
    tab: 'players', title: 'Players: remember how people play',
    body: [
      'Add the people you play with. For each one, note <b>how many hands they play</b>, <b>how they bet</b>, and anything else, like "bluffs a lot" or "only bets with good cards".',
      'On the Odds tab, tap them under <b>In the hand</b>. The odds then use their style. When someone who rarely bets suddenly bets, the app takes it seriously.',
      'Only you can see your notes.',
    ],
  },
  {
    tab: 'preflop', title: 'Preflop: which hands to play',
    body: [
      'Pick how many players and where you sit to see which starting cards to <b>raise</b> with (red) and which to fold. Acting early means playing fewer hands; the dealer can play the most.',
      'Tap <b>Someone raised</b> to see which hands to raise again, call, or fold. Tap any square to see that hand in plain words.',
    ],
  },
  {
    tab: 'train', title: 'Learn: get better away from the table',
    body: [
      '<b>Practice:</b> real spots. Pick fold, call or raise (or how much to bet) and get scored with the reason. Do 10 a day.',
      '<b>Play bots:</b> a full game against six bots with different styles. The coach shows your odds and the best move every street. Tap <b>Do it</b> to follow it, or turn the coach off to test yourself. After each hand it shows where you differed from the coach.',
      '<b>Lessons:</b> 12 short lessons, each with one idea and a quick check.',
    ],
  },
  {
    tab: 'sessions', title: 'Sessions: track your money',
    body: [
      '<b>Start</b> a session with your buy-in, add rebuys, and use <b>Check</b> with your current stack. A red warning appears when you pass your stop-loss: that\'s your signal to stop. <b>End</b> it with your cash-out.',
      'See your bankroll, profit per hour, and a graph. Set your starting bankroll and stop-loss under <b>Bankroll settings</b>.',
      '<b>Back up or move your data</b> saves everything to a file, for a new phone or just to be safe.',
    ],
  },
  {
    tab: null, title: 'Good to know',
    body: [
      '<b>Install it:</b> in Safari tap Share → <b>Add to Home Screen</b> (on Android: ⋮ → <b>Install app</b>). It then opens like an app and works with no signal.',
      '<b>No app can predict the next card.</b> Every hand is a fresh shuffle. The odds here are exact for the cards you can see, and that\'s the real edge.',
      '<b>Play fair:</b> use it for study, or at home games where everyone\'s fine with it. Real-money sites and casinos ban tools like this during a hand.',
    ],
  },
];

let i = 0;
let returnTo = 'odds'; // tab to go back to when the tour closes

function draw() {
  const s = STEPS[i];
  $('gTitle').textContent = s.title;
  $('gBody').innerHTML = s.body.map((t) => `<p>${t}</p>`).join('');
  $('gDots').innerHTML = STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
  $('gBack').hidden = i === 0;
  $('gNext').textContent = i === STEPS.length - 1 ? 'Got it' : 'Next';
  $('gCount').textContent = `${i + 1} of ${STEPS.length}`;
  if (s.tab && location.hash.slice(1) !== s.tab) location.hash = s.tab;
}

export function openGuide(tab) {
  returnTo = location.hash.slice(1) || 'odds';
  const k = tab ? STEPS.findIndex((s) => s.tab === tab) : 0;
  i = k >= 0 ? k : 0;
  $('guide').hidden = false;
  document.body.style.overflow = 'hidden';
  draw();
  $('gNext').focus();
}

function close() {
  $('guide').hidden = true;
  document.body.style.overflow = '';
  local.set('guide.seen', true);
  if (location.hash.slice(1) !== returnTo) location.hash = returnTo;
}

export function initGuide() {
  $('gNext').onclick = () => { if (i < STEPS.length - 1) { i++; draw(); } else close(); };
  $('gBack').onclick = () => { if (i > 0) { i--; draw(); } };
  $('gSkip').onclick = close;
  $('help').onclick = () => openGuide(location.hash.slice(1) || 'odds');
  document.addEventListener('keydown', (e) => {
    if ($('guide').hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') $('gNext').click();
    if (e.key === 'ArrowLeft' && i > 0) $('gBack').click();
  });
  if (!local.get('guide.seen', false)) openGuide(null);
}
