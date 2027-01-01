/**
 * The volume buttons and the mute switch of the iPhone in iOS 6. They only
 * change what the phone shows; the first press of a visit says so.
 */
import { isOn, phoneButton } from './phone-buttons';

const root = document.documentElement;
const find = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
const layer = find('ringer-layer');
const ringer = find('ringer');
const text = find('ringer-text');
const note = find('ringer-alert');
const okay = find('ringer-ok');
const muteSwitch = find('mute-switch');
const homeButton = find('home-button');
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
let focused: HTMLElement | null = null;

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

function showNote(byKeyboard: boolean) {
  state.told = true;
  bringToFront();
  note.hidden = false;
  if (!byKeyboard) return;
  focused = document.activeElement as HTMLElement | null;
  okay.focus({ preventScroll: true });
}

function closeNote() {
  note.hidden = true;
  focused?.focus({ preventScroll: true });
  focused = null;
}

function change(make: () => void, byKeyboard: boolean, isSwitch = false) {
  if (!note.hidden) return;
  ringer.toggleAttribute('data-switch', isSwitch);
  make();
  const isOff = 'asleep' in root.dataset; // Works, but doesn't light up the screen.
  if (!isOff && !state.told) showNote(byKeyboard);
  else if (!isOff) showRinger();
  update();
}

for (const button of document.querySelectorAll<HTMLElement>('[data-volume]')) {
  const step = Number(button.dataset.volume);
  phoneButton(button, {
    repeats: true,
    press: (byKeyboard) =>
      change(() => (state.level = Math.max(0, Math.min(state.level + step, bars.length))), byKeyboard),
  });
}
phoneButton(muteSwitch, { press: (byKeyboard) => change(() => (state.muted = !state.muted), byKeyboard, true) });

okay.addEventListener('click', () => {
  closeNote();
  showRinger(); // What the press was for
});

// The page under the note doesn't notice it: a list stays open.
for (const type of ['pointerdown', 'pointerup', 'mousedown', 'click', 'wheel']) {
  layer.addEventListener(type, (event) => {
    event.stopPropagation();
    if (type === 'mousedown') event.preventDefault();
  });
}
addEventListener(
  'keydown',
  (event) => {
    if (note.hidden || 'asleep' in root.dataset) return;
    event.stopImmediatePropagation();
    if (event.key === 'Tab') event.preventDefault(); // There is only OK.
    if (!['Enter', ' ', 'Escape'].includes(event.key) || event.repeat) return;
    event.preventDefault();
    okay.click();
  },
  { capture: true },
);
addEventListener('click', (event) => !note.hidden && isOn(homeButton, event) && closeNote(), { capture: true });

update();
