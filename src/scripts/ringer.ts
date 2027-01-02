/**
 * The volume buttons of the drawn iPhone, Windows Phone and HTC One, the mute
 * switch of the first, and the button that stands for it in the volume bar of the
 * second.
 * They only change what the phone shows; a banner says so at the first press of
 * a visit.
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
const volumeBar = find('volume-bar');
const volumeLevel = find('volume-level');
const modeButton = find('volume-mode');
const viewer = document.querySelector<HTMLDialogElement>('[data-viewer]');
const storageKey = 'ringer';

const loudest = { iPhone: bars.length, windowsPhone: 30 };
const state = { level: 8, windowsLevel: 20, muted: false, told: false };
const isWindowsPhone = () => root.dataset.theme === 'wp7';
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
  volumeLevel.textContent = String(state.windowsLevel).padStart(2, '0');
  modeButton.textContent = state.muted ? 'vibrate' : 'ring';
  modeButton.toggleAttribute('data-muted', state.muted);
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
  const shown = isWindowsPhone() ? volumeBar : ringer;
  shown.hidden = false;
  shown.removeAttribute('data-leaving');
  const level = `${state.level} of ${bars.length}`;
  text.textContent = ringer.hasAttribute('data-switch') ? (state.muted ? 'Silent' : 'On') : level;
  hideTimer = window.setTimeout(() => {
    shown.setAttribute('data-leaving', '');
    hideTimer = window.setTimeout(() => (shown.hidden = true), 400);
  }, root.dataset.theme === 'ios6' ? 1000 : 2500);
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
    press: () =>
      change(() => {
        if (isWindowsPhone()) state.windowsLevel = Math.max(0, Math.min(state.windowsLevel + step, loudest.windowsPhone));
        else state.level = Math.max(0, Math.min(state.level + step, loudest.iPhone));
      }),
  });
}
phoneButton(muteSwitch, { press: () => change(() => (state.muted = !state.muted), true) });
phoneButton(modeButton, { press: () => change(() => (state.muted = !state.muted)) });

update();
