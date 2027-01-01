/**
 * Plays the unlock animation of iOS 6. The page's head locks the screen when
 * the site opens on the home page; this does it when the theme is picked, lets
 * a click or a key skip ahead, and cleans up at the end.
 */
const root = document.documentElement;
/** When the slider has arrived and the lock screen starts to leave, in ms */
const unlockAt = 550;

const parts = () =>
  document.getAnimations().filter((animation) => (animation as CSSAnimation).animationName?.startsWith('ios6-'));

async function unlock() {
  await Promise.allSettled(parts().map((animation) => animation.finished));
  delete root.dataset.locked;
}

function skip() {
  if (!('locked' in root.dataset)) return;
  for (const animation of parts()) {
    if (Number(animation.currentTime) < unlockAt) animation.currentTime = unlockAt;
  }
}

addEventListener('pointerdown', skip);
addEventListener('keydown', skip);

new MutationObserver(([{ oldValue }]) => {
  const isPicked = root.dataset.theme === 'ios6' && oldValue !== 'ios6';
  if (isPicked) root.dataset.greeting = '';
  if (!isPicked || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  delete root.dataset.returned;
  root.dataset.locked = '';
  void unlock();
}).observe(root, { attributeFilter: ['data-theme'], attributeOldValue: true });

if ('locked' in root.dataset) void unlock();

export {};
