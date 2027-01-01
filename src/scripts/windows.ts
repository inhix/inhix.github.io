/**
 * Closing, dragging and enlarging for themes that show panels as windows.
 * A theme turns dragging on by setting --draggable: 1 on its panels, and
 * positions them with the --x, --y and --z set here.
 */
const panels = [...document.querySelectorAll<HTMLElement>('[data-panel]')];
const offsets = new Map(panels.map((panel) => [panel, { x: 0, y: 0 }]));
/** Where each enlarged panel was before. */
const normalOffsets = new Map<HTMLElement, { x: number; y: number }>();
let topLayer = 0;

const isDraggable = (panel: HTMLElement) =>
  getComputedStyle(panel).getPropertyValue('--draggable').trim() === '1';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

/** Moves a panel from its normal place, keeping it between header and page end. */
function moveTo(panel: HTMLElement, x: number, y: number) {
  const offset = offsets.get(panel)!;
  const rect = panel.getBoundingClientRect();
  if (!rect.width) return; // A closed viewer has no place on the page.
  const homeLeft = rect.left - offset.x;
  const homeTop = rect.top + scrollY - offset.y;
  // The photo viewer lies over the whole screen, the other panels on the desktop.
  const isOverlay = panel instanceof HTMLDialogElement;
  const desktopTop = isOverlay
    ? scrollY
    : (document.querySelector<HTMLElement>('.site-header')?.offsetHeight ?? 0);
  const desktopBottom = isOverlay ? scrollY + innerHeight : document.body.offsetHeight;

  offset.x = clamp(x, -homeLeft, document.documentElement.clientWidth - rect.width - homeLeft);
  offset.y = clamp(y, desktopTop - homeTop, desktopBottom - rect.height - homeTop);
  panel.style.setProperty('--x', `${offset.x}px`);
  panel.style.setProperty('--y', `${offset.y}px`);
}

/** Brings a panel back into view, after the window or the theme has changed. */
export function keepInView(panel: HTMLElement) {
  const offset = offsets.get(panel);
  if (offset && isDraggable(panel)) moveTo(panel, offset.x, offset.y);
}

/** Makes a panel larger, or puts it back to its normal size and place. */
export function setZoomed(panel: HTMLElement, zoomed: boolean) {
  if (panel.hasAttribute('data-zoomed') === zoomed) return;

  if (zoomed) {
    normalOffsets.set(panel, { ...offsets.get(panel)! });
    // Holds the rows at their height, so the other windows stay where they are.
    const page = document.querySelector<HTMLElement>('.page')!;
    page.style.setProperty('--rows', getComputedStyle(page).gridTemplateRows);
  }
  panel.toggleAttribute('data-zoomed', zoomed);

  // The small windows grow where they are, the others in the middle.
  if (!zoomed) moveTo(panel, normalOffsets.get(panel)!.x, normalOffsets.get(panel)!.y);
  else if (panel.classList.contains('preview')) keepInView(panel);
  else moveTo(panel, 0, 0);
}

/** Marks the other windows as behind this one. The photo viewer is always in front. */
function activate(panel: HTMLElement) {
  if (panel instanceof HTMLDialogElement) return;
  for (const other of panels) {
    if (!(other instanceof HTMLDialogElement)) other.toggleAttribute('data-behind', other !== panel);
  }
}

for (const panel of panels) {
  panel.addEventListener('pointerdown', () => {
    panel.style.setProperty('--z', String(++topLayer));
    activate(panel);
  });
  panel.addEventListener('focusin', () => activate(panel));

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

  bar?.addEventListener('dblclick', (event) => {
    if ((event.target as Element).closest('a, button') || !isDraggable(panel)) return;
    setZoomed(panel, !panel.hasAttribute('data-zoomed'));
  });
}

addEventListener('resize', () => {
  document.querySelector<HTMLElement>('.page')?.style.removeProperty('--rows');
  panels.forEach(keepInView);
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
