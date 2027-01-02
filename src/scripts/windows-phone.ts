/**
 * How Windows Phone 7 moves: the Back button, which HTC Sense has too, screens that slide sideways
 * (Start, About me and the photos), the pivot of the blog, and tiles that tilt when pressed.
 */
import { phoneButton } from './phone-buttons';

const root = document.documentElement;
const isOn = () => root.dataset.theme === 'wp7';
/** The arrow keys change the blog's list in HTC Sense too; sense-blog.ts has its swipes. */
const hasPivot = () => isOn() || root.dataset.theme === 'sense5';
const isHome = location.pathname === '/';

/** The part that slides sideways, where the page has one */
const strip = document.querySelector<HTMLElement>('[data-start], .cv:not(.intro__about) > .panel__body, .photos .folder');
/** Photos stop at any column. The other strips go one screen at a time. */
const hasColumns = strip?.matches('.folder') ?? false;
const pivot = [...document.querySelectorAll<HTMLInputElement>('[data-view-switch] input')];
const isCalm = matchMedia('(prefers-reduced-motion: reduce)');

/** How far the strip is scrolled at each place where it can stop */
function stops() {
  const parts = strip!.querySelectorAll<HTMLElement>(hasColumns ? '.photos-text, li' : ':scope > :not(button)');
  const lefts = [...parts].filter((part) => part.offsetWidth > 1).map((part) => part.offsetLeft);
  const end = strip!.scrollWidth - strip!.clientWidth;
  return [...new Set(lefts.map((left) => Math.min(left - lefts[0], end)))];
}

function nearest() {
  const distances = stops().map((stop) => Math.abs(stop - strip!.scrollLeft));
  return distances.indexOf(Math.min(...distances));
}

let frame = 0;

function stopSliding() {
  cancelAnimationFrame(frame);
  strip?.removeAttribute('data-moving');
}

/** Slides there as the phone did: off quickly, and a long time settling. */
function slideTo(index: number) {
  const all = stops();
  const to = all[Math.max(0, Math.min(index, all.length - 1))];
  const from = strip!.scrollLeft;
  stopSliding();
  if (isCalm.matches || Math.abs(to - from) < 1) return void (strip!.scrollLeft = to);

  const duration = 750;
  const start = performance.now();
  strip!.setAttribute('data-moving', ''); // Snapping would fight it.
  const move = (now: number) => {
    const progress = Math.max(0, Math.min((now - start) / duration, 1));
    strip!.scrollLeft = to - (to - from) * (1 - progress) ** 3.5;
    if (progress < 1) frame = requestAnimationFrame(move);
    else stopSliding();
  };
  frame = requestAnimationFrame(move);
}

/** Goes to the next or previous screen, or the other list of the pivot. */
function step(direction: -1 | 1) {
  if (strip) return slideTo(nearest() + direction);
  if (!pivot.length) return;
  const index = pivot.findIndex((option) => option.checked);
  pivot[(index + direction + pivot.length) % pivot.length].click();
}

document.querySelector('[data-phone-back]')?.addEventListener('click', () => {
  // Start is where Back ends. HTC Sense has its own home screen.
  if (isHome) return isOn() ? slideTo(0) : undefined;
  const { navigation } = window as { navigation?: { canGoBack: boolean } };
  const cameFromHere = navigation?.canGoBack ?? document.referrer.startsWith(location.origin);
  if (cameFromHere) history.back();
  else location.assign('/');
});

// Also from the lock screen, or with the screen off, as on the real phone
phoneButton(document.querySelector<HTMLElement>('[data-camera-button]')!, {
  press: () => {
    if (location.pathname !== '/photography/' || 'locked' in root.dataset) location.assign('/photography/');
  },
});

/** On Start, its button goes back to the tiles, and to the first of them. */
document.querySelector('[data-home-button]')?.addEventListener('click', (event) => {
  const { button, altKey, ctrlKey, metaKey, shiftKey } = event as MouseEvent;
  if (!isOn() || !isHome || !strip || button || altKey || ctrlKey || metaKey || shiftKey) return;
  event.preventDefault();
  const tiles = strip.firstElementChild!;
  // Out of sight they can be at the top already; otherwise they scroll there.
  const isAway = nearest() > 0;
  tiles.scrollTo({ top: 0, behavior: isAway || isCalm.matches ? 'instant' : 'smooth' });
  slideTo(0);
});

/** The arrow between the tiles and the apps points to the one that is out of sight. */
const arrow = document.querySelector<HTMLElement>('[data-start-arrow]');
if (arrow && strip) {
  const turn = () => {
    const way = strip.scrollWidth - strip.clientWidth;
    const progress = way > 0 ? Math.max(0, Math.min(strip.scrollLeft / way, 1)) : 0;
    const atApps = progress > 0.5;
    arrow.style.setProperty('--turn', String(progress));
    arrow.ariaLabel = atApps ? 'Start' : 'All apps';
    strip.toggleAttribute('data-at-apps', atApps);
  };
  strip.addEventListener('scroll', turn, { passive: true });
  arrow.addEventListener('click', () => step(strip.hasAttribute('data-at-apps') ? -1 : 1));
  turn();
}

document.addEventListener('keydown', (event) => {
  if (!(strip ? isOn() : hasPivot()) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if ((event.target as Element).closest('input, dialog, [role="listbox"]')) return;
  if (!strip && !pivot.length) return;
  event.preventDefault();
  step(event.key === 'ArrowRight' ? 1 : -1);
});

// Nothing moves on its own once someone takes hold of it.
strip?.addEventListener('wheel', stopSliding, { passive: true });
strip?.addEventListener('touchstart', stopSliding, { passive: true });

// The photos only go sideways, so an ordinary mouse wheel moves them too.
if (hasColumns) {
  strip!.addEventListener(
    'wheel',
    (event) => {
      if (!isOn() || event.ctrlKey || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const text = (event.target as Element).closest('.photos-text');
      if (text && text.scrollHeight > text.clientHeight + 1) return; // A long text scrolls itself.
      event.preventDefault();
      strip!.scrollLeft += event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 30 : 1);
    },
    { passive: false },
  );
}

// The mouse drags the strip, as a finger does by itself.
strip?.addEventListener('pointerdown', (start) => {
  if (!isOn() || start.pointerType !== 'mouse' || start.button !== 0) return;
  stopSliding();
  const from = strip.scrollLeft;
  const index = nearest();
  /** Start also goes up and down. */
  const list = (start.target as Element).closest<HTMLElement>('.start__page');
  const fromTop = list?.scrollTop ?? 0;
  let isVertical = false;
  let moved = 0;

  const drag = (event: PointerEvent) => {
    moved = start.clientX - event.clientX;
    if (!strip.hasAttribute('data-dragging')) {
      const up = Math.abs(start.clientY - event.clientY);
      if (Math.max(Math.abs(moved), up) < 8) return;
      isVertical = list !== null && up > Math.abs(moved);
      strip.setAttribute('data-dragging', '');
      strip.setAttribute('data-moving', '');
      strip.setPointerCapture(start.pointerId);
      getSelection()?.removeAllRanges();
    }
    if (isVertical) list!.scrollTop = fromTop + start.clientY - event.clientY;
    else strip.scrollLeft = from + moved;
  };
  const drop = () => {
    removeEventListener('pointermove', drag);
    removeEventListener('pointerup', drop);
    removeEventListener('pointercancel', drop);
    if (!strip.hasAttribute('data-dragging')) return;
    // The click that ends a drag shouldn't open what is under it.
    const ignore = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    addEventListener('click', ignore, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', ignore, { capture: true }));
    strip.removeAttribute('data-dragging');
    if (isVertical) strip.removeAttribute('data-moving');
    else if (hasColumns) slideTo(nearest());
    else slideTo(Math.abs(moved) > 40 ? index + Math.sign(moved) : index);
  };
  addEventListener('pointermove', drag);
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
});
strip?.addEventListener('dragstart', (event) => isOn() && event.preventDefault());

// A sideways swipe anywhere on the blog changes its list.
if (pivot.length) {
  let start: PointerEvent | undefined;
  const page = document.querySelector<HTMLElement>('.page')!;
  page.addEventListener('pointerdown', (event) => {
    start = isOn() && event.pointerType === 'touch' ? event : undefined;
  });
  page.addEventListener('pointerup', (event) => {
    if (!start) return;
    const x = event.clientX - start.clientX;
    const y = event.clientY - start.clientY;
    start = undefined;
    if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) step(x < 0 ? 1 : -1);
  });
}

/** A tile sinks in on the side where it is pressed. */
for (const tile of document.querySelectorAll<HTMLElement>('.tile')) {
  tile.addEventListener('pointerdown', ({ clientX, clientY }) => {
    const { left, top, width, height } = tile.getBoundingClientRect();
    tile.style.setProperty('--tilt-x', String((clientX - left) / width - 0.5));
    tile.style.setProperty('--tilt-y', String((clientY - top) / height - 0.5));
  });
}
