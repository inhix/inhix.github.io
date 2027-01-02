/**
 * The home screen of HTC Sense 5: the middle button changes between BlinkFeed
 * and all apps. The address remembers which, so Back from an app leads there.
 */
const root = document.documentElement;
const isOn = () => root.dataset.theme === 'sense5';
const home = document.querySelector<HTMLElement>('[data-sense]')!;
const screen = home.querySelector<HTMLElement>('[data-sense-screen]')!;
const button = home.querySelector<HTMLElement>('[data-sense-apps]')!;
const hash = '#apps';

function showApps(isOpen: boolean) {
  if (isOpen === home.hasAttribute('data-apps')) return;
  home.toggleAttribute('data-apps', isOpen);
  button.ariaLabel = isOpen ? 'BlinkFeed' : 'All apps';
  screen.scrollTop = 0;
  history.replaceState(history.state, '', isOpen ? hash : location.pathname);
}

button.addEventListener('click', () => showApps(!home.hasAttribute('data-apps')));
if (isOn() && location.hash === hash) showApps(true);

// The key with the house goes to BlinkFeed, and to the top of it.
document.querySelector('[data-home-button]')?.addEventListener('click', (event) => {
  if (!isOn()) return;
  event.preventDefault();
  if (home.hasAttribute('data-apps')) return showApps(false);
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  screen.scrollTo({ top: 0, behavior: isCalm ? 'instant' : 'smooth' });
});
document.querySelector('[data-phone-back]')?.addEventListener('click', () => isOn() && showApps(false));

export {};
