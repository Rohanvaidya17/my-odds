import { RANKS, SUITS } from '../engine/cards.js';
import { cardFace } from './cardFace.js';
import { state, $, SLOT_ORDER, BOARD_SLOTS, usedCards, notify } from './state.js';

const slotHTML = (k) =>
  `<button class="slot${state.active === k ? ' on' : ''}" data-k="${k}" aria-label="Slot ${k}">${
    state.slots[k] === null ? '' : cardFace(state.slots[k])
  }</button>`;

export function drawTable() {
  $('hS').innerHTML = slotHTML('h0') + slotHTML('h1');
  $('bS').innerHTML =
    ['b0', 'b1', 'b2'].map(slotHTML).join('') +
    '<span class="gap"></span>' + slotHTML('b3') + '<span class="gap"></span>' + slotHTML('b4');
  $('vS').innerHTML = slotHTML('v0') + slotHTML('v1');

  const used = usedCards();
  $('picker').innerHTML = [0, 1, 2, 3]
    .map((s) =>
      Array.from({ length: 13 }, (_, i) => {
        const c = (12 - i) * 4 + s;
        return `<button data-c="${c}" class="${used.has(c) ? 'used' : ''}" aria-label="${RANKS[c >> 2]}${SUITS[s]}">${cardFace(c)}</button>`;
      }).join(''),
    )
    .join('');
}

export function changed() {
  drawTable();
  notify();
}

export function setHero(a, b) {
  state.slots.h0 = a;
  state.slots.h1 = b;
  state.active = 'b0';
  changed();
}

export function initTable() {
  document.addEventListener('click', (e) => {
    const slot = e.target.closest('.slot');
    if (slot) { state.active = slot.dataset.k; drawTable(); return; }

    const pick = e.target.closest('#picker button');
    if (!pick) return;
    const c = +pick.dataset.c;
    const { slots } = state;

    if (slots[state.active] === c) { slots[state.active] = null; changed(); return; }
    for (const k of SLOT_ORDER) if (slots[k] === c) slots[k] = null;
    slots[state.active] = c;

    // Entering an opponent card switches opponent 1 to "exact hand".
    if (state.active[0] === 'v' && $('vMode').value !== 'exact') {
      $('vMode').value = 'exact';
      $('vMode').dispatchEvent(new Event('change'));
    }

    // Move to the next empty slot (opponent slots only from opponent slots).
    const i = SLOT_ORDER.indexOf(state.active);
    for (let j = 1; j <= SLOT_ORDER.length; j++) {
      const k = SLOT_ORDER[(i + j) % SLOT_ORDER.length];
      if (slots[k] === null && (k[0] !== 'v' || state.active[0] === 'v')) { state.active = k; break; }
    }
    changed();
  });

  $('clrB').onclick = () => { BOARD_SLOTS.forEach((k) => (state.slots[k] = null)); state.active = 'b0'; changed(); };
  $('clrV').onclick = () => { state.slots.v0 = state.slots.v1 = null; state.active = 'v0'; changed(); };
  $('clrA').onclick = () => { SLOT_ORDER.forEach((k) => (state.slots[k] = null)); state.active = 'h0'; changed(); };
  $('randH').onclick = () => {
    state.slots.h0 = state.slots.h1 = null;
    const used = usedCards();
    const free = [];
    for (let c = 0; c < 52; c++) if (!used.has(c)) free.push(c);
    const a = free.splice((Math.random() * free.length) | 0, 1)[0];
    const b = free[(Math.random() * free.length) | 0];
    setHero(Math.max(a, b), Math.min(a, b));
  };
}
