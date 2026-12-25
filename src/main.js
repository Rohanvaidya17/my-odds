import './pwa.js';
import { parseCard } from './engine/cards.js';
import { state, $ } from './ui/state.js';
import { initTable, drawTable } from './ui/table.js';
import { initCalc, run, buildRange, schedule } from './ui/calc.js';
import { initOdds } from './ui/odds.js';
import { initOuts } from './ui/outs.js';
import { initChart, markRange } from './ui/chart.js';

// Starting spot: A♠K♥ on K♣8♥2♦ against a normal player's likely hands.
Object.assign(state.slots, {
  h0: parseCard('As'), h1: parseCard('Kh'),
  b0: parseCard('Kc'), b1: parseCard('8h'), b2: parseCard('2d'),
});
state.active = 'b3';
$('vMode').value = 'range';

initTable();
initOdds();
initCalc();
initOuts();
initChart({
  rankingReady: () => {
    buildRange();
    markRange();
    if ($('vMode').value === 'range') schedule();
  },
});
drawTable();
run();
