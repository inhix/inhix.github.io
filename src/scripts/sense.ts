/**
 * The home screens of HTC Sense 5: BlinkFeed, and to the right of it the one
 * with widgets. The middle button changes between them and all apps. The
 * address remembers which one it was, so Back from an app leads there.
 */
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

let frame = 0;

function stopSliding() {
  cancelAnimationFrame(frame);
  pages.removeAttribute('data-moving');
}

/** Slides to BlinkFeed or to the widgets. */
function slideTo(isWidgets: boolean, isInstant = isCalm.matches) {
  stopSliding();
  const from = pages.scrollLeft;
  const to = isWidgets ? pages.clientWidth : 0;
  if (isInstant || Math.abs(to - from) < 1) return void (pages.scrollLeft = to);
  const start = performance.now();
  pages.setAttribute('data-moving', ''); // Snapping would fight it.
  const move = (now: number) => {
    const progress = Math.max(0, Math.min((now - start) / 350, 1));
    pages.scrollLeft = to - (to - from) * (1 - progress) ** 3;
    if (progress < 1) frame = requestAnimationFrame(move);
    else stopSliding();
  };
  frame = requestAnimationFrame(move);
}

function showApps(isOpen: boolean) {
  if (isOpen === hasApps()) return;
  stopSliding();
  home.toggleAttribute('data-apps', isOpen);
  button.ariaLabel = isOpen ? 'Home screen' : 'All apps';
  screen.scrollTop = 0;
  // The apps take the place of both screens.
  if (!isOpen) slideTo(hasWidgets(), true);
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
pages.addEventListener('wheel', stopSliding, { passive: true });
pages.addEventListener('touchstart', stopSliding, { passive: true });

button.addEventListener('click', () => showApps(!hasApps()));
turn.addEventListener('click', () => slideTo(!hasWidgets()));

if (isOn() && location.hash === '#apps') showApps(true);
if (isOn() && location.hash === '#widgets') {
  atWidgets(true);
  slideTo(true, true);
}

// Another width, as when a phone is turned, would leave it between the two.
new ResizeObserver(() => isOn() && !hasApps() && slideTo(hasWidgets(), true)).observe(pages);

document.addEventListener('keydown', (event) => {
  if (!isOn() || hasApps() || 'locked' in root.dataset) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if ((event.target as Element).closest('input, dialog, [role="listbox"]')) return;
  event.preventDefault();
  slideTo(event.key === 'ArrowRight');
});

// The mouse drags the screens, as a finger does by itself.
pages.addEventListener('pointerdown', (start) => {
  if (!isOn() || hasApps() || start.pointerType !== 'mouse' || start.button !== 0) return;
  stopSliding();
  const from = pages.scrollLeft;
  const wasWidgets = hasWidgets();
  let moved = 0;
  let isDragged = false;

  const drag = (event: PointerEvent) => {
    moved = start.clientX - event.clientX;
    if (!isDragged) {
      if (Math.abs(moved) < 8) return;
      isDragged = true;
      pages.setAttribute('data-moving', '');
      pages.setPointerCapture(start.pointerId);
    }
    pages.scrollLeft = from + moved;
  };
  const drop = () => {
    removeEventListener('pointermove', drag);
    removeEventListener('pointerup', drop);
    removeEventListener('pointercancel', drop);
    if (!isDragged) return;
    // The click that ends a drag shouldn't open what is under it.
    const ignore = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    addEventListener('click', ignore, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', ignore, { capture: true }));
    slideTo(Math.abs(moved) > 40 ? moved > 0 : wasWidgets);
  };
  addEventListener('pointermove', drag);
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
});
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
