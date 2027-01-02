/**
 * Plays the unlock animation of iOS 6, Windows Phone 7 and HTC Sense 5. The page's head locks
 * the screen when the site opens on the home page; this does it when the theme is picked, lets
 * a click or a key skip ahead, and cleans up at the end.
 */
const root = document.documentElement;
/** When the slider has arrived and the lock screen starts to leave, in ms */
const unlockAt = 550;

const parts = () =>
  document.getAnimations().filter((animation) => (animation as CSSAnimation).animationName?.match(/^(ios6-|wp7lock-|sense5lock-)/));

/** Waits until the lock screen has left. False if the phone was locked again. */
export async function finishUnlock() {
  const state = root.dataset.locked;
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!isCalm) await Promise.allSettled(parts().map((animation) => animation.finished));
  if (root.dataset.locked !== state) return false;
  delete root.dataset.locked;
  return true;
}

function skip() {
  if (root.dataset.locked !== '') return; // The power button's lock waits for the slider.
  for (const animation of parts()) {
    if (Number(animation.currentTime) < unlockAt) animation.currentTime = unlockAt;
  }
}

addEventListener('pointerdown', skip);
addEventListener('keydown', skip);

new MutationObserver(([{ oldValue }]) => {
  const { theme = '' } = root.dataset;
  const isPicked = ['ios6', 'wp7', 'sense5'].includes(theme) && oldValue !== theme;
  if (isPicked) root.dataset.greeting = '';
  if (!isPicked || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  delete root.dataset.returned;
  root.dataset.locked = '';
  void finishUnlock();
}).observe(root, { attributeFilter: ['data-theme'], attributeOldValue: true });

if ('locked' in root.dataset) void finishUnlock();
