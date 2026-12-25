import { $, esc, on, signed, amount, toast } from './app.js';
import { data, save, remove, saveSettings } from './store.js';

const invested = (s) => (s.buyins || []).reduce((a, b) => a + b, 0);
const result = (s) => (s.cashout ?? 0) - invested(s);
const hours = (s) => Math.max(0, ((s.end ? s.end : Date.now()) - s.start) / 3.6e6);
const live = () => data.sessions.find((s) => !s.end);
const done = () => data.sessions.filter((s) => s.end).sort((a, b) => a.start - b.start);
const cls = (x) => (x > 0 ? 'pos' : x < 0 ? 'neg' : '');
const dur = (h) => (h < 1 ? `${Math.round(h * 60)}m` : `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`);

let stackCheck = null;

function drawLive() {
  const s = live();
  const box = $('sLive');
  if (!s) {
    box.innerHTML = `<form class="card live" id="sStart">
      <h3 class="ch" style="margin:0">Start a session</h3>
      <div class="row2"><label class="form" style="margin:0"><span>Game</span><input id="sGame" maxlength="40" placeholder="e.g. $1/$2 home game" value="${esc(data.settings.lastGame || '')}"></label></div>
      <div class="row2"><input id="sBuy" type="number" inputmode="decimal" min="0" placeholder="Buy-in" required value="${esc(data.settings.lastBuyin || '')}"><button class="go" type="submit">Start</button></div>
    </form>`;
    return;
  }
  const inv = invested(s);
  const stop = +data.settings.stopLoss || 0;
  const down = stackCheck !== null ? stackCheck - inv : null;
  box.innerHTML = `<div class="card live">
    <div><span class="lab">${esc(s.game || 'Session')} · started ${new Date(s.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · <span id="sDur">${dur(hours(s))}</span></span>
      <div class="big">${amount(inv)} <span style="font-size:18px;color:var(--mute);font-family:Inter">in play</span></div></div>
    ${down !== null ? `<div>Right now: <b class="${cls(down)}" style="font-size:22px">${signed(down)}</b></div>` : ''}
    ${down !== null && stop && down <= -stop ? `<div class="warn">You're down ${amount(-down)}, past your stop-loss of ${amount(stop)}. This is the point you set to quit.</div>` : ''}
    <div class="row2"><input id="sStack" type="number" inputmode="decimal" min="0" placeholder="Your stack now" value="${stackCheck ?? ''}"><button id="sCheck">Check</button></div>
    <div class="row2"><input id="sRebuy" type="number" inputmode="decimal" min="0" placeholder="Rebuy amount"><button id="sAdd">Add rebuy</button></div>
    <div class="row2"><input id="sOut" type="number" inputmode="decimal" min="0" placeholder="Cashed out"><button class="go" id="sEnd">End session</button></div>
  </div>`;
}

function drawStats() {
  const ss = done();
  const bank = +data.settings.bankroll || 0;
  const total = ss.reduce((a, s) => a + result(s), 0);
  const hrs = ss.reduce((a, s) => a + hours(s), 0);
  const wins = ss.filter((s) => result(s) > 0).length;
  const best = ss.length ? Math.max(...ss.map(result)) : 0, worst = ss.length ? Math.min(...ss.map(result)) : 0;
  const stat = (k, v, c = '') => `<div><small>${k}</small><b class="${c}">${v}</b></div>`;
  $('sStats').innerHTML =
    stat('Bankroll', amount(bank + total)) +
    stat('Total profit', signed(total), cls(total)) +
    stat('Per hour', hrs ? signed(total / hrs) : '–', cls(total)) +
    stat('Winning sessions', ss.length ? `${wins} of ${ss.length}` : '–') +
    stat('Best session', ss.length ? signed(best) : '–', cls(best)) +
    stat('Worst session', ss.length ? signed(worst) : '–', cls(worst));
  drawChart();

  const list = [...ss].reverse();
  $('sList').innerHTML = list.length
    ? list.map((s) => `<article class="card item">
        <div class="top"><h3>${esc(s.game || 'Session')}</h3><b class="${cls(result(s))}" style="font-size:20px">${signed(result(s))}</b></div>
        <span class="meta">${new Date(s.start).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${dur(hours(s))} · in ${amount(invested(s))}, out ${amount(s.cashout ?? 0)}</span>
        <div class="btns"><button class="del" data-del="${esc(s.id)}">Delete</button></div>
      </article>`).join('')
    : '<p class="sub2">No finished sessions yet. Start one above, or add a past session.</p>';
}

function drawChart() {
  const svg = $('sChart');
  const w = svg.clientWidth || 320, h = 160, pad = 8;
  const ss = done();
  const bank = +data.settings.bankroll || 0;
  if (ss.length < 2) {
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" fill="#a8c4b6" font-size="14" text-anchor="middle">Finish two sessions to see your graph</text>`;
    return;
  }
  const pts = [bank];
  for (const s of ss) pts.push(pts.at(-1) + result(s));
  const lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
  const x = (i) => pad + (i / (pts.length - 1)) * (w - pad * 2);
  const y = (v) => pad + 18 + (1 - (v - lo) / span) * (h - pad * 2 - 30);
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const up = pts.at(-1) >= pts[0];
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = `<line x1="${pad}" x2="${w - pad}" y1="${y(bank)}" y2="${y(bank)}" stroke="rgba(255,255,255,.2)" stroke-dasharray="4 4"/>
    <path d="${d}" fill="none" stroke="${up ? '#7fe0ae' : '#ff8a80'}" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${x(pts.length - 1)}" cy="${y(pts.at(-1))}" r="4" fill="${up ? '#7fe0ae' : '#ff8a80'}"/>
    <text x="${w - pad}" y="14" fill="#f4f2ea" font-size="13" text-anchor="end">${amount(pts.at(-1))}</text>
    <text x="${pad}" y="14" fill="#a8c4b6" font-size="13">${amount(pts[0])} start</text>`;
}

function drawSettings() {
  if (document.activeElement !== $('setBank')) $('setBank').value = data.settings.bankroll ?? '';
  if (document.activeElement !== $('setStop')) $('setStop').value = data.settings.stopLoss ?? '';
}

export function initSessions() {
  const today = new Date();
  $('spDate').value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  $('sLive').addEventListener('submit', async (e) => {
    e.preventDefault();
    const buy = +$('sBuy').value;
    if (!(buy > 0)) return;
    const game = $('sGame').value.trim();
    stackCheck = null;
    await save('sessions', { start: Date.now(), end: null, game, buyins: [buy], cashout: null });
    toast('Session started. Good luck!');
    if (game !== data.settings.lastGame || buy !== +data.settings.lastBuyin) saveSettings({ lastGame: game, lastBuyin: buy });
  });
  $('sLive').addEventListener('click', async (e) => {
    const s = live();
    if (!s) return;
    if (e.target.id === 'sCheck') {
      const v = $('sStack').value;
      stackCheck = v === '' ? null : +v;
      drawLive();
    }
    if (e.target.id === 'sAdd') {
      const v = +$('sRebuy').value;
      if (v > 0) { await save('sessions', { ...s, buyins: [...(s.buyins || []), v] }); toast(`Rebuy of ${amount(v)} added`); }
    }
    if (e.target.id === 'sEnd') {
      const v = $('sOut').value;
      if (v === '') { $('sOut').focus(); $('sOut').placeholder = 'Enter your cash-out first'; return; }
      stackCheck = null;
      const res = +v - invested(s);
      await save('sessions', { ...s, end: Date.now(), cashout: +v });
      toast(`Session saved: ${signed(res)}`);
    }
  });
  $('sPastF').addEventListener('submit', async (e) => {
    e.preventDefault();
    const [y, m, d] = $('spDate').value.split('-').map(Number);
    const hrs = +$('spHrs').value || 0;
    const start = new Date(y, m - 1, d, 19, 0).getTime(); // local evening; only the date matters
    await save('sessions', { start, end: start + hrs * 3.6e6, game: $('spGame').value.trim(), buyins: [+$('spIn').value], cashout: +$('spOut').value });
    $('sPastF').reset();
    $('spDate').value = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    $('sPast').open = false;
  });
  $('sList').addEventListener('click', (e) => {
    const b = e.target.closest('.del');
    if (!b) return;
    if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = 'Tap again to delete'; setTimeout(() => { b.classList.remove('arm'); b.textContent = 'Delete'; }, 3000); return; }
    remove('sessions', b.dataset.del);
  });
  $('setBank').onchange = () => saveSettings({ bankroll: +$('setBank').value || 0 });
  $('setStop').onchange = () => saveSettings({ stopLoss: +$('setStop').value || 0 });

  on('sessions', () => { drawLive(); drawStats(); });
  on('settings', () => { drawStats(); drawSettings(); if (!live()) drawLive(); });
  const ro = new ResizeObserver(drawChart);
  ro.observe($('sChart'));
  setInterval(() => { const s = live(); const el = $('sDur'); if (s && el) el.textContent = dur(hours(s)); }, 30000);
  drawLive(); drawStats(); drawSettings();
}
