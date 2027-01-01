/**
 * Closing and dragging for themes that show panels as windows.
 * A theme turns dragging on by setting --draggable: 1 on its panels, and
 * positions them with the --x, --y and --z set here.
 */
const panels = [...document.querySelectorAll<HTMLElement>('[data-panel]')];
const offsets = new Map(panels.map((panel) => [panel, { x: 0, y: 0 }]));
let topLayer = 0;

const isDraggable = (panel: HTMLElement) =>
  getComputedStyle(panel).getPropertyValue('--draggable').trim() === '1';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

/** Moves a panel from its normal place, keeping it between header and page end. */
function moveTo(panel: HTMLElement, x: number, y: number) {
  const offset = offsets.get(panel)!;
  const rect = panel.getBoundingClientRect();
  const homeLeft = rect.left - offset.x;
  const homeTop = rect.top + scrollY - offset.y;
  const desktopTop = document.querySelector<HTMLElement>('.site-header')?.offsetHeight ?? 0;
  const desktopBottom = document.body.offsetHeight;

  offset.x = clamp(x, -homeLeft, document.documentElement.clientWidth - rect.width - homeLeft);
  offset.y = clamp(y, desktopTop - homeTop, desktopBottom - rect.height - homeTop);
  panel.style.setProperty('--x', `${offset.x}px`);
  panel.style.setProperty('--y', `${offset.y}px`);
}

for (const panel of panels) {
  panel.addEventListener('pointerdown', () => panel.style.setProperty('--z', String(++topLayer)));

  const bar = panel.querySelector<HTMLElement>('.panel__bar');
  bar?.addEventListener('pointerdown', (start) => {
    const onControl = (start.target as Element).closest('a, button');
    if (start.button !== 0 || onControl || !isDraggable(panel)) return;

    const from = { ...offsets.get(panel)! };
    const drag = (event: PointerEvent) =>
      moveTo(panel, from.x + event.clientX - start.clientX, from.y + event.clientY - start.clientY);

    bar.setPointerCapture(start.pointerId);
    bar.addEventListener('pointermove', drag);
    bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', drag), { once: true });
  });
}

addEventListener('resize', () => {
  for (const panel of panels) {
    if (isDraggable(panel)) moveTo(panel, offsets.get(panel)!.x, offsets.get(panel)!.y);
  }
});

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-close]')) {
  button.addEventListener('click', () => {
    // Marked rather than deleted, so themes without windows still show it.
    button.closest('[data-panel]')?.setAttribute('data-closed', '');

    // Keep keyboard users in place: go to the next window, or the site name.
    const next = document.querySelector<HTMLElement>('[data-panel]:not([data-closed]) [data-close]');
    (next ?? document.querySelector<HTMLElement>('.brand'))?.focus({ preventScroll: true });
  });
}
