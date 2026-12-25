// Backup and restore: one JSON file holding players, sessions and settings.
// Restoring merges by id, so restoring twice never duplicates anything.

import { $, on } from './app.js';
import { data, save, saveSettings, status } from './store.js';

const msg = (t) => ($('bkMsg').textContent = t);

function snapshot() {
  return JSON.stringify({
    app: 'my-odds', version: 1, exported: new Date().toISOString(),
    players: data.players, sessions: data.sessions, settings: data.settings,
  }, null, 1);
}

async function restore(text) {
  let b;
  try { b = JSON.parse(text); } catch { return msg('That isn’t a backup: it couldn’t be read as JSON.'); }
  if (!b || b.app !== 'my-odds' || !Array.isArray(b.players) || !Array.isArray(b.sessions)) {
    return msg('That file isn’t a My odds backup.');
  }
  const okP = b.players.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string');
  const okS = b.sessions.filter((s) => s && typeof s.id === 'string' && typeof s.start === 'number');
  for (const p of okP) await save('players', p);
  for (const s of okS) await save('sessions', s);
  if (b.settings && typeof b.settings === 'object') {
    const { bankroll, stopLoss, lastGame, lastBuyin } = b.settings;
    await saveSettings({ ...(bankroll !== undefined && { bankroll }), ...(stopLoss !== undefined && { stopLoss }), ...(lastGame !== undefined && { lastGame }), ...(lastBuyin !== undefined && { lastBuyin }) });
  }
  msg(`Restored ${okP.length} player${okP.length === 1 ? '' : 's'} and ${okS.length} session${okS.length === 1 ? '' : 's'}.`);
}

function where() {
  $('bkWhere').textContent = status === 'cloud'
    ? 'Your data is synced privately to your Claude account. A backup file is an extra copy you keep.'
    : 'Your data is saved only on this device. Save a backup now and then, and use it to move to a new phone.';
}

export function initBackup() {
  $('bkSave').onclick = () => {
    const d = new Date();
    const name = `my-odds-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    const file = new File([snapshot()], name, { type: 'application/json' });
    // Phones: the share sheet lets you save to Files, Drive or send it to yourself.
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], title: 'My odds backup' }).then(() => msg('Backup shared.')).catch(() => {});
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    msg('Backup saved as ' + name + '. If nothing downloaded, use Copy backup instead.');
  };
  $('bkCopy').onclick = () => {
    navigator.clipboard.writeText(snapshot())
      .then(() => msg('Backup copied. Paste it into a note or message to yourself.'))
      .catch(() => { $('bkText').value = snapshot(); msg('Couldn’t copy automatically: the backup is in the box above, select it and copy.'); });
  };
  $('bkFile').onchange = async () => {
    const f = $('bkFile').files[0];
    if (f) await restore(await f.text());
    $('bkFile').value = '';
  };
  $('bkRestore').onclick = () => {
    const t = $('bkText').value.trim();
    if (!t) return msg('Paste a backup into the box first.');
    restore(t);
  };
  on('status', where);
  where();
}
