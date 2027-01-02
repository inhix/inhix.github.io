/**
 * The home screens of HTC Sense 5: BlinkFeed, and to the right of it the one
 * with widgets. The middle button changes between them and all apps. The
 * address remembers which one it was, so Back from an app leads there.
 */
import { trackpadSwipes } from './trackpad';

const root = document.documentElement;
const isOn = () => root.dataset.theme === 'sense5';
const isCalm = matchMedia('(prefers-reduced-motion: reduce)');
const home = document.querySelector<HTMLElement>('[data-sense]')!;
const pages = home.querySelector<HTMLElement>('[data-sense-pages]')!;
const screen = home.querySelector<HTMLElement>('[data-sense-screen]')!;
const button = home.querySelector<HTMLElement>('[data-sense-apps]')!;
const turn = home.querySelector<HTMLElement>('[data-sense-turn]')!;

const hasApps = () => home.hasAttribute('data-apps');
const hasWidgets = () => home.hasAttribute('data-at-widgets');

function remember() {
  const hash = hasApps() ? '#apps' : hasWidgets() ? '#widgets' : '';
  if (location.hash !== hash) history.replaceState(history.state, '', hash || location.pathname);
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
let frame = 0;
/** Where it is heading while it slides */
let heading: boolean | undefined;

function stopSliding() {
  cancelAnimationFrame(frame);
  heading = undefined;
  pages.removeAttribute('data-moving');
}

/**
 * Slides to BlinkFeed or to the widgets, like the home screen of Android 4.2:
 * off quickly, with a long soft stop. After a flick, whose speed is in pixels
 * per millisecond, it takes less time.
 */
function slideTo(isWidgets: boolean, { speed = 0, isInstant = isCalm.matches } = {}) {
  stopSliding();
  const from = pages.scrollLeft;
  const width = pages.clientWidth;
  const to = isWidgets ? width : 0;
  if (isInstant || Math.abs(to - from) < 1) return void (pages.scrollLeft = to);

  let duration = 550;
  if (speed) {
    const influence = Math.sin((Math.min(1, Math.abs(to - from) / width) - 0.5) * 0.15 * Math.PI);
    duration = Math.min(750, (4 * (width / 2) * (1 + influence)) / Math.max(speed, 1.5 * unit()));
  }
  const start = performance.now();
  heading = isWidgets;
  pages.setAttribute('data-moving', '');
  const move = (now: number) => {
    const progress = clamp((now - start) / duration, 0, 1);
    pages.scrollLeft = to - (to - from) * (1 - progress) ** 5;
    if (progress < 1) frame = requestAnimationFrame(move);
    else stopSliding();
  };
  frame = requestAnimationFrame(move);
}

/** One of Android's own pixels, of which the HTC One was 360 wide */
const unit = () => pages.clientWidth / 360;

function showApps(isOpen: boolean) {
  if (isOpen === hasApps()) return;
  stopSliding();
  home.toggleAttribute('data-apps', isOpen);
  button.ariaLabel = isOpen ? 'Home screen' : 'All apps';
  screen.scrollTop = 0;
  // The apps take the place of both screens.
  if (!isOpen) slideTo(hasWidgets(), { isInstant: true });
  remember();
}

function atWidgets(isThere: boolean) {
  home.toggleAttribute('data-at-widgets', isThere);
  turn.ariaLabel = isThere ? 'BlinkFeed' : 'Widgets';
}

let settled = 0;
pages.addEventListener(
  'scroll',
  () => {
    if (!isOn() || hasApps() || !pages.clientWidth) return;
    atWidgets(pages.scrollLeft > pages.clientWidth / 2);
    clearTimeout(settled);
    settled = window.setTimeout(remember, 150);
  },
  { passive: true },
);

button.addEventListener('click', () => showApps(!hasApps()));
turn.addEventListener('click', () => slideTo(!hasWidgets()));

if (isOn() && location.hash === '#apps') showApps(true);
if (isOn() && location.hash === '#widgets') {
  atWidgets(true);
  slideTo(true, { isInstant: true });
}

// Another width, as when a phone is turned, would leave it between the two.
new ResizeObserver(() => {
  if (!isOn() || hasApps()) return;
  trackpad.reset();
  slideTo(hasWidgets(), { isInstant: true });
}).observe(pages);

document.addEventListener('keydown', (event) => {
  if (!isOn() || hasApps() || 'locked' in root.dataset) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if ((event.target as Element).closest('input, dialog, [role="listbox"]')) return;
  event.preventDefault();
  slideTo(event.key === 'ArrowRight');
});

// A finger or the mouse takes hold of the screens, and lets them go again.
let isHeld = false;
pages.addEventListener('pointerdown', (start) => {
  if (!isOn() || hasApps() || isHeld || !start.isPrimary || start.button !== 0) return;
  isHeld = true;
  const wasWidgets = heading ?? hasWidgets();
  // Also while they still slide, and then they stay under the finger.
  const isCaught = heading !== undefined;
  stopSliding();
  const from = pages.scrollLeft;
  const points = [{ x: start.clientX, time: start.timeStamp }];
  let origin = start.clientX;
  let isDragged = false;

  const drag = (event: PointerEvent) => {
    if (event.pointerId !== start.pointerId) return;
    const { clientX: x, timeStamp: time } = event;
    points.push({ x, time });
    while (points.length > 2 && time - points[0].time > 80) points.shift();
    if (!isDragged) {
      const distance = Math.abs(x - start.clientX);
      if (distance < 8 || distance < Math.abs(event.clientY - start.clientY)) return;
      isDragged = true;
      origin = x; // So they don't jump.
      pages.setAttribute('data-moving', '');
      pages.setPointerCapture(start.pointerId);
    }
    pages.scrollLeft = from + origin - x;
  };
  const drop = (event: PointerEvent) => {
    if (event.pointerId !== start.pointerId) return;
    isHeld = false;
    removeEventListener('pointermove', drag);
    removeEventListener('pointerup', drop);
    removeEventListener('pointercancel', drop);
    if (!isDragged && !isCaught) return;
    if (event.type === 'pointerup') {
      // The click that ends a drag shouldn't open what is under it.
      const ignore = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
      };
      addEventListener('click', ignore, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', ignore, { capture: true }));
    }
    const moved = start.clientX - event.clientX;
    if (!isDragged || event.type === 'pointercancel') return slideTo(wasWidgets);
    // Held still at the end, it isn't a flick.
    const speed = (points[0].x - event.clientX) / Math.max(1, event.timeStamp - points[0].time);
    const isFlick = Math.abs(moved) > 25 * unit() && Math.abs(speed) > 0.5 * unit();
    if (isFlick) slideTo(speed > 0, { speed: Math.abs(speed) });
    else slideTo(Math.abs(moved) > pages.clientWidth * 0.4 ? moved > 0 : wasWidgets);
  };
  addEventListener('pointermove', drag);
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
});

const trackpad = trackpadSwipes({
  places: () => [0, pages.clientWidth],
  current: () => Number(heading ?? hasWidgets()),
  position: () => pages.scrollLeft,
  width: () => pages.clientWidth,
  moveTo: (position) => {
    pages.setAttribute('data-moving', '');
    pages.scrollLeft = position;
  },
  slideTo: (index, speed) => slideTo(index === 1, { speed }),
  stop: stopSliding,
  distance: () => pages.clientWidth / 4,
});
pages.addEventListener(
  'wheel',
  (event) => {
    if (!isOn() || hasApps() || event.ctrlKey) return;
    const isSideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (!isSideways && trackpad.swipe.done) return;
    event.preventDefault(); // Also keeps the browser from going back a page.
    if (event.deltaX && !isHeld) trackpad.follow(event.deltaX * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1), event.timeStamp);
  },
  { passive: false },
);
pages.addEventListener('dragstart', (event) => isOn() && event.preventDefault());

// The key with the house goes to BlinkFeed, and to the top of it.
document.querySelector('[data-home-button]')?.addEventListener('click', (event) => {
  if (!isOn()) return;
  event.preventDefault();
  if (hasApps()) {
    atWidgets(false);
    return showApps(false);
  }
  const isAway = hasWidgets();
  screen.scrollTo({ top: 0, behavior: isAway || isCalm.matches ? 'instant' : 'smooth' });
  slideTo(false);
});
document.querySelector('[data-phone-back]')?.addEventListener('click', () => isOn() && showApps(false));

/** Today, in the calendar */
function showDay() {
  const now = new Date();
  const name = (options: Intl.DateTimeFormatOptions) => now.toLocaleString('en-US', options);
  home.querySelector('[data-sense-month]')!.textContent = `${name({ weekday: 'short' })} | ${name({ month: 'short' })}`;
  const digits = [...String(now.getDate())].map((digit) => {
    const picture = document.createElement('i');
    picture.style.setProperty('--digit', digit);
    return picture;
  });
  home.querySelector('[data-sense-day]')!.replaceChildren(...digits);
}
showDay();
document.addEventListener('visibilitychange', showDay);

export {};
