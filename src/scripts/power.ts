/**
 * The power button of the drawn iPhone and Windows Phone. It turns the screen
 * off and locks the phone. It or the home button turns the screen on again, and
 * opening the lock brings back the page as it was: nothing is closed or loaded.
 * The iPhone has a slider for that; on Windows Phone the picture is pushed up.
 *
 * On <html>, data-asleep means the screen is off. data-locked is 'held' while
 * the slider waits and 'open' while the lock screen leaves.
 */
import { finishUnlock } from './lock-screen';
import { isOn, phoneButton } from './phone-buttons';

const root = document.documentElement;
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const button = find('[data-power-button]');
const homeButton = find('[data-home-button]');
const darkness = find('[data-screen-off]');
const statusBar = find('.status-bar');
const lock = find('.lock');
const ringerLayer = find('[data-ringer-layer]');
const track = find('.lock__track');
const text = find('.lock__text');
const knob = find('.lock__knob');
const sheet = find('.lock__sheet');
const backButton = find('[data-phone-back]');
const searchButton = find('.wp-buttons--search');
const isWindowsPhone = () => root.dataset.theme === 'wp7';
/** What opens the lock */
const handle = () => (isWindowsPhone() ? sheet : knob);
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
  if (root.dataset.locked === 'held') return settle();
  // Without these for a moment, so that the icons fly in again.
  delete root.dataset.returned;
  delete root.dataset.locked;
  if (!moved.some(({ part }) => part === lock)) moveToViewer(statusBar, lock);
  void root.offsetWidth;
  showTime();
  root.dataset.locked = 'held';
  settle();
  lock.ariaHidden = null;
  handle().tabIndex = 0;
  if (!covered.length) {
    const page = viewer?.open ? [...viewer.children] : document.querySelectorAll('.site-header, #main');
    covered = ([...page] as HTMLElement[]).filter((part) => ![darkness, statusBar, lock, ringerLayer].includes(part));
    for (const part of covered) part.inert = true;
  }
}

function wake(byKeyboard = false) {
  if (lockTimer) holdLock();
  delete root.dataset.asleep;
  if (byKeyboard) handle().focus({ preventScroll: true });
}

async function open() {
  root.dataset.locked = 'open';
  if (!(await finishUnlock())) return; // The power button came in between.
  settle();
  lock.ariaHidden = 'true';
  knob.tabIndex = sheet.tabIndex = -1;
  for (const part of covered) part.inert = false;
  covered = [];
  for (const { part, place } of moved) place.replaceWith(part);
  moved = [];
  if (focused !== document.activeElement) focused?.focus({ preventScroll: true, focusVisible: wasMarked } as FocusOptions);
  isBusy = false;
}

/** Everything back in its place */
function settle() {
  slideTo(0);
  lift(0);
}

// The slider of the iPhone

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

// The picture of Windows Phone: it follows the finger up, and falls back if let go too early.

const isCalm = matchMedia('(prefers-reduced-motion: reduce)');
let falling: Animation | undefined;
let lifted = 0;
let pushedAt: number | undefined;
/** Where the finger was last, when, and how fast it moved up, in pixels per ms */
let last = { y: 0, time: 0, speed: 0 };

function lift(distance: number) {
  falling?.cancel();
  lifted = distance;
  lock.style.setProperty('--lifted', `${-distance}px`);
}

/** Drops from where it is, and bounces. */
function fall(from: number, rise: Keyframe[] = []) {
  lift(0);
  if (isCalm.matches) return;
  const bounce = Math.min(from * 0.22, sheet.offsetHeight * 0.05);
  const up = 'cubic-bezier(0.2, 0.6, 0.5, 1)';
  const down = 'cubic-bezier(0.5, 0, 0.8, 0.4)';
  falling = sheet.animate(
    [
      ...rise,
      { translate: `0 ${-from}px`, easing: down, offset: rise.length ? 0.3 : 0 },
      { translate: '0 0', easing: up, offset: 0.58 },
      { translate: `0 ${-bounce}px`, easing: down, offset: 0.74 },
      { translate: '0 0', easing: up, offset: 0.88 },
      { translate: `0 ${-bounce / 4}px`, easing: down, offset: 0.94 },
      { translate: '0 0', offset: 1 },
    ],
    { duration: rise.length ? 800 : 620 },
  );
}

/** What a tap does: the picture hops, to show which way it opens. */
const hop = () => fall(sheet.offsetHeight * 0.12, [{ translate: '0 0', easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)', offset: 0 }]);

const canPush = () => root.dataset.locked === 'held' && !('asleep' in root.dataset);

sheet.addEventListener('pointerdown', (event) => {
  if (!canPush() || event.button !== 0) return;
  sheet.setPointerCapture(event.pointerId);
  lift(0);
  pushedAt = event.clientY;
  last = { y: event.clientY, time: event.timeStamp, speed: 0 };
});
sheet.addEventListener('pointermove', (event) => {
  if (pushedAt === undefined) return;
  const time = event.timeStamp - last.time;
  if (time > 0) last = { y: event.clientY, time: event.timeStamp, speed: (last.y - event.clientY) / time };
  lift(Math.max(0, Math.min(pushedAt - event.clientY, sheet.offsetHeight)));
});
sheet.addEventListener('pointerup', (event) => {
  if (pushedAt === undefined) return;
  pushedAt = undefined;
  const isFlick = last.speed > 0.4 && event.timeStamp - last.time < 80 && lifted > 20;
  if (!canPush()) lift(0);
  else if (isFlick || lifted > sheet.offsetHeight * 0.35) void open();
  else if (lifted < 6) hop();
  else fall(lifted);
});
sheet.addEventListener('pointercancel', () => {
  if (pushedAt === undefined) return;
  pushedAt = undefined;
  fall(lifted);
});
// The same without pushing, for keyboards and screen readers
sheet.addEventListener('click', ({ detail }) => {
  if (detail === 0 && canPush()) void open();
});
sheet.addEventListener('keydown', ({ key }) => {
  if (key === 'ArrowUp' && canPush()) void open();
});

function showTime() {
  const now = new Date();
  const show = (name: string, text: string) => (sheet.querySelector(`[data-${name}]`)!.textContent = text);
  show('clock', `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`);
  show('weekday', now.toLocaleString('en-US', { weekday: 'long' }));
  show('date', now.toLocaleString('en-US', { month: 'long', day: 'numeric' }));
}
setInterval(() => root.dataset.locked === 'held' && showTime(), 5000);

// The buttons

phoneButton(button, { press: (byKeyboard) => ('asleep' in root.dataset ? wake(byKeyboard) : sleep()) });

addEventListener(
  'click',
  (event) => {
    if (!isBusy) return;
    if ([homeButton, backButton, searchButton].some((other) => isOn(other, event))) {
      event.preventDefault();
      event.stopPropagation();
      if ('asleep' in root.dataset) wake(event.detail === 0);
      else if (isWindowsPhone() && canPush()) hop();
    } else if (event.target === viewer) {
      event.stopPropagation(); // Would close the photo.
    }
  },
  { capture: true },
);
// Would close the list of themes.
addEventListener('pointerdown', (event) => isBusy && isOn(homeButton, event) && event.stopPropagation(), { capture: true });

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
  if (!button.getClientRects().length) wake();
});
