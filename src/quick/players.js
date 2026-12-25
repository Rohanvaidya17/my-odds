import { $, esc, on, STYLES, AGGR, styleOf, aggrOf, toast } from './app.js';
import { data, save, remove } from './store.js';

let editing = null; // player id or null for new
let form = { style: 'normal', aggr: 'normal' };

function segHTML(items, value) {
  return items.map((x) => `<button type="button" data-v="${x.id}" class="${x.id === value ? 'on' : ''}">${x.label}</button>`).join('');
}

function drawForm() {
  $('pStyle').innerHTML = segHTML(STYLES, form.style);
  $('pAggr').innerHTML = segHTML(AGGR, form.aggr);
}

function openForm(p) {
  editing = p ? p.id : null;
  form = { style: p?.style || 'normal', aggr: p?.aggr || 'normal' };
  $('pName').value = p?.name || '';
  $('pNotes').value = p?.notes || '';
  $('pSave').textContent = p ? 'Save changes' : 'Save player';
  drawForm();
  $('pForm').hidden = false;
  $('pAdd').hidden = true;
  $('pName').focus();
}

function closeForm() {
  $('pForm').hidden = true;
  $('pAdd').hidden = false;
  editing = null;
}

function drawList() {
  const ps = [...data.players].sort((a, b) => a.name.localeCompare(b.name));
  $('pList').innerHTML = ps.length
    ? ps.map((p) => `<article class="card item">
        <div class="top"><h3>${esc(p.name)}</h3><span class="meta">${p.updated ? new Date(p.updated).toLocaleDateString() : ''}</span></div>
        <div><span class="tag">${styleOf(p).label}</span><span class="tag">${aggrOf(p).label}</span></div>
        ${p.notes ? `<p>${esc(p.notes)}</p>` : ''}
        <div class="btns"><button data-edit="${esc(p.id)}">Edit</button><button class="del" data-del="${esc(p.id)}">Delete</button></div>
      </article>`).join('')
    : '<p class="sub2">No players yet.</p>';
}

export function initPlayers() {
  $('pAdd').onclick = () => openForm(null);
  $('pCancel').onclick = closeForm;
  $('pForm').addEventListener('click', (e) => {
    const b = e.target.closest('.seg button');
    if (!b) return;
    if (b.parentElement.id === 'pStyle') form.style = b.dataset.v;
    else form.aggr = b.dataset.v;
    drawForm();
  });
  $('pForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('pName').value.trim();
    if (!name) return;
    const old = data.players.find((p) => p.id === editing);
    await save('players', { ...(old || {}), id: editing || undefined, name, notes: $('pNotes').value.trim(), style: form.style, aggr: form.aggr, updated: Date.now() });
    toast(old ? `${name} updated` : `${name} added. Tap them under "In the hand" on the Odds tab.`);
    closeForm();
  });
  $('pList').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.edit) return openForm(data.players.find((p) => p.id === b.dataset.edit));
    if (b.dataset.del) {
      // Second tap confirms, so a stray tap can't delete notes.
      if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = 'Tap again to delete'; setTimeout(() => { b.classList.remove('arm'); b.textContent = 'Delete'; }, 3000); return; }
      remove('players', b.dataset.del);
      toast('Player deleted');
    }
  });
  on('players', drawList);
  drawList();
}
