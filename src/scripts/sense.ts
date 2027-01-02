/**
 * The home screens of HTC Sense 5: BlinkFeed, and to the right of it the one
 * with widgets. The middle button changes between them and all apps. The
 * address remembers which one it was, so Back from an app leads there.
 */
import { androidPager } from './android-pager';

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

const pager = androidPager({
  area: pages,
  isOn: () => isOn() && !hasApps(),
  count: 2,
  current: () => Number(hasWidgets()),
  width: () => pages.clientWidth,
  position: () => pages.scrollLeft,
  moveTo: (position) => (pages.scrollLeft = position),
});

function nameButtons() {
  button.ariaLabel = hasApps() ? 'Home screen' : 'All apps';
  turn.ariaLabel = hasWidgets() ? 'BlinkFeed' : 'Widgets';
}

function showApps(isOpen: boolean) {
  if (isOpen === hasApps()) return;
  home.toggleAttribute('data-apps', isOpen);
  nameButtons();
  screen.scrollTop = 0;
  // The apps take the place of both screens.
  if (!isOpen) pager.jumpTo(Number(hasWidgets()));
  remember();
}

function atWidgets(isThere: boolean) {
  home.toggleAttribute('data-at-widgets', isThere);
  nameButtons();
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
turn.addEventListener('click', () => pager.slideTo(hasWidgets() ? 0 : 1));

// The page itself already opened the one in the address.
nameButtons();

// Another width, as when a phone is turned, would leave it between the two.
new ResizeObserver(() => {
  if (!isOn() || hasApps()) return;
  pager.jumpTo(Number(hasWidgets()));
}).observe(pages);

document.addEventListener('keydown', (event) => {
  if (!isOn() || hasApps() || 'locked' in root.dataset) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if ((event.target as Element).closest('input, dialog, [role="listbox"]')) return;
  event.preventDefault();
  pager.slideTo(event.key === 'ArrowRight' ? 1 : 0);
});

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
  pager.slideTo(0);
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
