import { $, app, local, emit, toast, haptic } from './app.js';
import { openGuide } from './guide.js';

/* global __APP_VERSION__ */
const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

function draw() {
  $('setSize').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.v === app.tableSize));
  $('setStyle').value = local.get('style', '40');
  $('setHaptics').checked = local.get('haptics', true);
  $('ver').textContent = 'v' + VERSION;
}

function open() { draw(); $('sheet').hidden = false; document.body.style.overflow = 'hidden'; $('sClose').focus(); }
function close() { $('sheet').hidden = true; document.body.style.overflow = ''; }

export function initSettings() {
  $('gear').onclick = open;
  $('sClose').onclick = close;
  $('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').hidden) close(); });

  $('setSize').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    app.tableSize = +b.dataset.v;
    local.set('size', app.tableSize);
    emit('tableSize');
    haptic();
    draw();
  });
  $('setStyle').onchange = () => {
    local.set('style', $('setStyle').value);
    $('qStyle').value = $('setStyle').value;
    $('qStyle').dispatchEvent(new Event('change'));
  };
  $('setHaptics').onchange = () => { local.set('haptics', $('setHaptics').checked); haptic(15); };
  $('setTour').onclick = () => { close(); openGuide(null); };
  $('setBackup').onclick = () => {
    close();
    location.hash = 'sessions';
    setTimeout(() => { $('bk').open = true; $('bk').scrollIntoView({ block: 'start' }); }, 50);
  };
  let armed = false;
  $('setReset').onclick = () => {
    if (!armed) {
      armed = true;
      $('setReset').textContent = 'Tap again: this deletes players, sessions and scores on this device';
      setTimeout(() => { armed = false; $('setReset').textContent = 'Reset all app data on this device'; }, 4000);
      return;
    }
    try { Object.keys(localStorage).filter((k) => k.startsWith('myodds.')).forEach((k) => localStorage.removeItem(k)); } catch {}
    toast('App data cleared');
    setTimeout(() => location.reload(), 600);
  };
}
