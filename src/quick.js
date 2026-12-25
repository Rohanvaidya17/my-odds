import './pwa.js';
import { $, on, toast } from './quick/app.js';
import { connect, status } from './quick/store.js';
import { buildRanking } from './quick/ranking.js';
import { initOdds } from './quick/odds.js';
import { initPlayers } from './quick/players.js';
import { initPreflop } from './quick/preflop.js';
import { initSessions } from './quick/sessions.js';
import { initBackup } from './quick/backup.js';
import { initTrain } from './quick/train.js';
import { initGuide } from './quick/guide.js';
import { initSettings } from './quick/settings.js';

const VIEWS = { odds: 'My odds', players: 'Players', preflop: 'Preflop', train: 'Learn', sessions: 'Sessions' };

function route() {
  const h = location.hash.slice(1);
  const v = VIEWS[h] ? h : 'odds';
  for (const k of Object.keys(VIEWS)) $('v-' + k).hidden = k !== v;
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.t === v));
  $('vTitle').textContent = VIEWS[v];
  if (v === 'sessions') window.dispatchEvent(new Event('resize'));
}

const SYNC = { local: 'Saved on this device', connecting: 'Connecting…', cloud: 'Private · synced', offline: 'Offline: not synced' };
on('status', (s) => ($('sync').textContent = SYNC[s] || ''));
on('error', (msg) => { $('sync').textContent = msg; toast(msg); });

initOdds();
initPlayers();
initPreflop();
initSessions();
initBackup();
initTrain();
window.addEventListener('hashchange', route);
route();
$('sync').textContent = SYNC[status];
buildRanking();
connect();
initGuide();
initSettings();

// Never fail silently: show a way out if something breaks.
let shownError = false;
const oops = () => {
  if (shownError) return;
  shownError = true;
  toast('Something went wrong.', { label: 'Reload', onClick: () => location.reload(), ms: 15000 });
};
window.addEventListener('error', oops);
window.addEventListener('unhandledrejection', oops);
window.addEventListener('app-updated', () => toast('A new version of My odds is ready.', { label: 'Update', onClick: () => location.reload() }));
