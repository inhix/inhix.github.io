/**
 * The power button of the iPhone in iOS 6. It turns the screen off and locks
 * the phone. It or the home button turns the screen on again, and sliding the
 * lock open brings back the page as it was: nothing is closed or loaded.
 *
 * On <html>, data-asleep means the screen is off. data-locked is 'held' while
 * the slider waits and 'open' while the lock screen leaves.
 */
import { finishUnlock } from './lock-screen';

const root = document.documentElement;
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const button = find('[data-power-button]');
const homeButton = find('[data-home-button]');
const darkness = find('[data-screen-off]');
const statusBar = find('.status-bar');
const lock = find('.lock');
const track = find('.lock__track');
const text = find('.lock__text');
const knob = find('.lock__knob');
const viewer = document.querySelector<HTMLDialogElement>('[data-viewer]');

/** How long the screen takes to go dark, in ms; ios6.css has it too */
const darkAfter = 130;
const slideTime = 300;

let isBusy = false; // From the power button until the phone is unlocked
let lockTimer = 0;
let focused: HTMLElement | null = null;
/** Whether it was marked as focused, which it isn't after a click */
let wasMarked = false;
let covered: HTMLElement[] = [];
/** Where the parts were that had to move into the photo viewer */
let moved: { part: HTMLElement; place: Comment }[] = [];

/** An open photo is above everything else on the page, except what is in it. */
function moveToViewer(...parts: HTMLElement[]) {
  if (!viewer?.open) return;
  for (const part of parts) {
    const place = document.createComment('');
    part.replaceWith(place);
    viewer.append(part);
    moved.push({ part, place });
  }
}

function sleep() {
  if (!isBusy) {
    isBusy = true;
    focused = document.activeElement as HTMLElement | null;
    wasMarked = !!focused?.matches(':focus-visible');
    moveToViewer(darkness);
    void darkness.offsetWidth; // Starts out clear, also after a move.
  }
  root.dataset.asleep = '';
  lockTimer = window.setTimeout(holdLock, darkAfter);
}

/** Puts up the lock screen, in the dark. */
function holdLock() {
  clearTimeout(lockTimer);
  lockTimer = 0;
  if (root.dataset.locked === 'held') return slideTo(0);
  // Without these for a moment, so that the icons fly in again.
  delete root.dataset.returned;
  delete root.dataset.locked;
  if (!moved.some(({ part }) => part === lock)) moveToViewer(statusBar, lock);
  void root.offsetWidth;
  root.dataset.locked = 'held';
  slideTo(0);
  lock.ariaHidden = null;
  knob.tabIndex = 0;
  if (!covered.length) {
    const page = viewer?.open ? [...viewer.children] : document.querySelectorAll('.site-header, #main');
    covered = ([...page] as HTMLElement[]).filter((part) => ![darkness, statusBar, lock].includes(part));
    for (const part of covered) part.inert = true;
  }
}

function wake(byKeyboard = false) {
  if (lockTimer) holdLock();
  delete root.dataset.asleep;
  if (byKeyboard) knob.focus({ preventScroll: true });
}

async function open() {
  root.dataset.locked = 'open';
  if (!(await finishUnlock())) return; // The power button came in between.
  slideTo(0);
  lock.ariaHidden = 'true';
  knob.tabIndex = -1;
  for (const part of covered) part.inert = false;
  covered = [];
  for (const { part, place } of moved) place.replaceWith(part);
  moved = [];
  if (focused !== document.activeElement) focused?.focus({ preventScroll: true, focusVisible: wasMarked } as FocusOptions);
  isBusy = false;
}

// The slider

const room = () => track.clientWidth - knob.offsetWidth - 2 * knob.offsetLeft;

function slideTo(distance: number, animated = false) {
  lock.toggleAttribute('data-sliding', animated);
  knob.style.translate = distance ? `${distance}px` : '';
  // The words are gone before the button gets halfway.
  text.style.opacity = distance ? String(Math.max(0, 1 - (distance / room()) * 2.5)) : '';
}

let grabbedAt: number | undefined;
const pulled = ({ clientX }: PointerEvent) => Math.max(0, Math.min(clientX - grabbedAt!, room()));

knob.addEventListener('pointerdown', (event) => {
  if (root.dataset.locked !== 'held' || event.button !== 0) return;
  knob.setPointerCapture(event.pointerId);
  grabbedAt = event.clientX;
});
knob.addEventListener('pointermove', (event) => {
  if (grabbedAt !== undefined) slideTo(pulled(event));
});
knob.addEventListener('pointerup', (event) => {
  if (grabbedAt === undefined) return;
  const isOpen = pulled(event) > room() * 0.96;
  grabbedAt = undefined;
  if (isOpen && !('asleep' in root.dataset)) void open();
  else slideTo(0, true);
});
knob.addEventListener('pointercancel', () => {
  grabbedAt = undefined;
  slideTo(0, true);
});

/** The same without dragging, for keyboards and screen readers */
function slideOpen() {
  if (root.dataset.locked !== 'held' || 'asleep' in root.dataset) return;
  slideTo(room(), true);
  setTimeout(() => {
    if (root.dataset.locked === 'held' && !('asleep' in root.dataset)) void open();
  }, slideTime);
}
knob.addEventListener('click', ({ detail }) => {
  if (detail === 0) slideOpen();
});
knob.addEventListener('keydown', ({ key }) => {
  if (key === 'ArrowRight') slideOpen();
});

// The buttons. Behind an open photo they can't be clicked, but the photo's
// dialog gets the click, so this goes by its place.

function isOn(element: HTMLElement, event: MouseEvent) {
  if (element.contains(event.target as Node)) return true;
  if (!viewer?.open || event.target !== viewer) return false;
  const { left, right, top, bottom } = element.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  return x > left && x < right && y > top && y < bottom;
}

const isOff = () => 'asleep' in root.dataset;

addEventListener(
  'click',
  (event) => {
    const isPower = isOn(button, event);
    const isHome = isBusy && isOn(homeButton, event);
    if (isPower || isHome) {
      event.preventDefault();
      event.stopPropagation();
      if (isOff()) wake(event.detail === 0);
      else if (isPower) sleep();
    } else if (isBusy && event.target === viewer) {
      event.stopPropagation(); // Would close the photo.
    }
  },
  { capture: true },
);

// Anywhere else, a press closes the list of themes.
for (const type of ['pointerdown', 'mousedown'] as const) {
  addEventListener(
    type,
    (event) => {
      const isPower = isOn(button, event);
      if (type === 'pointerdown') button.toggleAttribute('data-pressed', isPower && event.button === 0);
      if (!isPower && !(isBusy && isOn(homeButton, event))) return;
      event.stopPropagation();
      if (type === 'mousedown') event.preventDefault(); // Keeps the focus where it is.
    },
    { capture: true },
  );
}
for (const type of ['pointerup', 'pointercancel']) {
  addEventListener(type, () => button.removeAttribute('data-pressed'), { capture: true });
}

// What happens on the lock screen stays there.
for (const part of [darkness, lock, statusBar]) {
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'wheel']) {
    part.addEventListener(type, (event) => isBusy && event.stopPropagation(), { passive: true });
  }
}
addEventListener('focusout', (event) => isBusy && event.stopPropagation(), { capture: true });
addEventListener(
  'keydown',
  (event) => {
    if (isBusy && event.key === 'Escape') event.preventDefault(); // Would close the photo.
  },
  { capture: true },
);
viewer?.addEventListener('cancel', (event) => isBusy && event.preventDefault());

// If the window has become too small for the drawn phone, its button is gone.
darkness.addEventListener('click', () => {
  if (isOff() && !button.getClientRects().length) wake();
});
