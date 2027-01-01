/**
 * A double tap on the top bar goes back to the top, in themes that set
 * --tap-to-top: 1. One tap on the status bar is enough, as on a real iPhone.
 */
const header = document.querySelector<HTMLElement>('.site-header');
const statusBarHeight = 20;
let lastTap = -Infinity;
let pressedAt = { x: 0, y: 0 };

document.addEventListener('pointerdown', (event) => {
  pressedAt = { x: event.clientX, y: event.clientY };
});

// Not 'click', which an iPhone doesn't send for plain text.
document.addEventListener('pointerup', (event) => {
  const target = event.target as Element;
  if (!header || event.button !== 0 || target.closest('a, button, dialog, [role="listbox"]')) return;
  if (getComputedStyle(header).getPropertyValue('--tap-to-top').trim() !== '1') return;

  const { left, right, top, bottom } = header.getBoundingClientRect();
  const { clientX, clientY } = event;
  if (clientX < left || clientX > right || clientY < top || clientY > bottom) return;
  if (Math.hypot(clientX - pressedAt.x, clientY - pressedAt.y) > 10) return;

  const isDouble = event.timeStamp - lastTap < 400;
  lastTap = event.timeStamp;
  if (!isDouble && clientY - top > statusBarHeight) return;

  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  // Inside the drawn iPhone the page area scrolls, on a phone the whole page.
  document.querySelector('.page')?.scrollTo({ top: 0, behavior });
  window.scrollTo({ top: 0, behavior });
});
