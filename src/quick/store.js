// Players, sessions and settings.
//
// On the published page they live in the viewer's private area of the
// artifact database (data/users/<id>/...), which nobody else can read,
// and sync across devices. Run locally (npm run dev) there is no database,
// so they fall back to this browser's localStorage.

import { local, emit } from './app.js';

const KINDS = ['players', 'sessions'];
export const data = {
  players: local.get('players', []),
  sessions: local.get('sessions', []),
  settings: local.get('settings', {}),
};
export let status = 'local'; // 'local' | 'connecting' | 'cloud' | 'offline'
let cloud = null;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const body = ({ id, ...rest }) => rest;
const setStatus = (s) => { status = s; emit('status', s); };

export async function connect() {
  const c = window.claude;
  if (!c || typeof c.use !== 'function') return setStatus('local');
  setStatus('connecting');
  let db = null, id = null, canWrite = null;
  try {
    db = await c.use('db');
    const user = await c.use('user');
    id = user ? await user.id() : null;
    canWrite = user && user.can ? await user.can('data.write') : null;
  } catch { /* fall through to local */ }
  // People the page is shared with as viewers can't save to the artifact's
  // storage, so their data stays on their own device instead.
  if (!db || !id || canWrite === false) return setStatus('local');

  const profile = db.doc('data/users/' + id + '/profile');
  cloud = { col: (k) => profile.collection(k), settings: profile.collection('settings').doc('main') };
  const timer = setTimeout(() => status === 'connecting' && setStatus('offline'), 10000);

  for (const k of KINDS) {
    let confirmed = false;
    cloud.col(k).onSnapshot(
      (snap) => {
        if (!cloud) return; // switched to this device's storage
        const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        if (!confirmed && !snap.metadata.fromCache) {
          confirmed = true;
          clearTimeout(timer);
          setStatus('cloud');
          // Anything saved on this device before the store answered moves up once.
          // The local copy is cleared only after the store has accepted it.
          const have = new Set(list.map((x) => x.id));
          const pending = local.get(k, []).filter((it) => !have.has(it.id));
          list.push(...pending);
          Promise.all(pending.map((it) => cloud.col(k).doc(it.id).set(body(it))))
            .then(() => { if (cloud) local.set(k, []); })
            .catch((e) => refused(e) && goLocal());
        }
        data[k] = list;
        emit(k);
      },
      () => setStatus('offline'),
    );
  }

  let settingsConfirmed = false;
  cloud.settings.onSnapshot(
    (s) => {
      if (!cloud) return;
      if (s.exists) { data.settings = { ...s.data() }; emit('settings'); }
      if (!settingsConfirmed && !s.metadata.fromCache) {
        settingsConfirmed = true;
        const old = local.get('settings', {});
        if (!s.exists && Object.keys(old).length) {
          data.settings = { ...old };
          emit('settings');
          cloud.settings.set(old).then(() => { if (cloud) local.set('settings', {}); }).catch((e) => refused(e) && goLocal());
        } else if (s.exists) local.set('settings', {});
      }
    },
    () => {},
  );
}

// A refused write means this viewer may not save to the artifact's storage
// (e.g. a shared link): from then on keep everything on this device.
function goLocal() {
  cloud = null;
  for (const k of KINDS) local.set(k, data[k]);
  local.set('settings', data.settings);
  setStatus('local');
}

const refused = (e) => !!e && ['invalid_argument', 'not_granted', 'revoked', 'capability_disabled'].includes(e.code);

async function write(fn) {
  try { await fn(); } catch (e) {
    if (refused(e)) return goLocal();
    emit('error', e && e.code === 'quota_exceeded' ? 'Storage is full: delete some old sessions.' : 'Could not save. Check your connection and try again.');
  }
}

export async function save(kind, item) {
  const it = { ...item, id: item.id || uid() };
  const i = data[kind].findIndex((x) => x.id === it.id);
  if (i >= 0) data[kind][i] = it; else data[kind].push(it);
  emit(kind);
  if (cloud) await write(() => cloud.col(kind).doc(it.id).set(body(it)));
  else local.set(kind, data[kind]);
  return it;
}

export async function remove(kind, id) {
  data[kind] = data[kind].filter((x) => x.id !== id);
  emit(kind);
  if (cloud) await write(() => cloud.col(kind).doc(id).delete());
  else local.set(kind, data[kind]);
}

export async function saveSettings(patch) {
  data.settings = { ...data.settings, ...patch };
  emit('settings');
  if (cloud) await write(() => cloud.settings.set({ ...data.settings }));
  else local.set('settings', data.settings);
}
