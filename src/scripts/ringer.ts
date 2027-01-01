/**
 * The volume buttons and the mute switch of the iPhone in iOS 6. They only
 * change what the phone shows; a banner says so at the first press of a visit.
 */
import { phoneButton } from './phone-buttons';

const root = document.documentElement;
const find = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
const layer = find('ringer-layer');
const ringer = find('ringer');
const text = find('ringer-text');
const note = find('ringer-note');
const muteSwitch = find('mute-switch');
const bars = [...ringer.querySelectorAll('i')];
const viewer = document.querySelector<HTMLDialogElement>('[data-viewer]');
const storageKey = 'ringer';

const state = { level: 8, muted: false, told: false };
try {
  Object.assign(state, JSON.parse(sessionStorage.getItem(storageKey) ?? '{}'));
} catch {
  // Storage can be blocked; each page then starts at half volume.
}

let hideTimer = 0;

function update() {
  bars.forEach((bar, index) => bar.toggleAttribute('data-on', index < state.level));
  ringer.toggleAttribute('data-muted', state.muted);
  muteSwitch.ariaPressed = String(state.muted);
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Storage can be blocked; it still works on this page.
  }
}

/** An open photo is above everything else on the page, except what is in it. */
function bringToFront() {
  const parent = viewer?.open ? viewer : document.body;
  if (layer.parentElement !== parent) parent.append(layer);
}

function showRinger() {
  bringToFront();
  clearTimeout(hideTimer);
  ringer.hidden = false;
  ringer.removeAttribute('data-leaving');
  const level = `${state.level} of ${bars.length}`;
  text.textContent = ringer.hasAttribute('data-switch') ? (state.muted ? 'Silent' : 'On') : level;
  hideTimer = window.setTimeout(() => {
    ringer.setAttribute('data-leaving', '');
    hideTimer = window.setTimeout(() => (ringer.hidden = true), 400);
  }, 1000);
}

function showNote() {
  state.told = true;
  delete root.dataset.greeting; // This banner takes the place of the greeting.
  root.dataset.noted = '';
  note.hidden = false;
}

note.addEventListener('animationend', () => {
  note.hidden = true;
  delete root.dataset.noted;
});

function change(make: () => void, isSwitch = false) {
  ringer.toggleAttribute('data-switch', isSwitch);
  make();
  const isOff = 'asleep' in root.dataset; // Works, but doesn't light up the screen.
  if (!isOff) showRinger();
  if (!isOff && !state.told) showNote();
  update();
}

for (const button of document.querySelectorAll<HTMLElement>('[data-volume]')) {
  const step = Number(button.dataset.volume);
  phoneButton(button, {
    repeats: true,
    press: () => change(() => (state.level = Math.max(0, Math.min(state.level + step, bars.length)))),
  });
}
phoneButton(muteSwitch, { press: () => change(() => (state.muted = !state.muted), true) });

update();
