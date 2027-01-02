/**
 * How Windows Phone 7 moves: the Back button, screens that slide sideways
 * (Start and About me), the pivot of the blog, and tiles that tilt when pressed.
 */
const root = document.documentElement;
const isOn = () => root.dataset.theme === 'wp7';
const isHome = location.pathname === '/';

/** The part that slides sideways, where the page has one */
const strip = document.querySelector<HTMLElement>('[data-start], .cv:not(.intro__about) > .panel__body');
const pivot = [...document.querySelectorAll<HTMLInputElement>('[data-view-switch] input')];

const screens = () =>
  [...strip!.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.offsetWidth > 1);
/** How far the strip is scrolled when this screen is at its start */
const placeOf = (screen: HTMLElement) => screen.offsetLeft - screens()[0].offsetLeft;

function nearest() {
  const distances = screens().map((screen) => Math.abs(placeOf(screen) - strip!.scrollLeft));
  return distances.indexOf(Math.min(...distances));
}

function slideTo(index: number) {
  const all = screens();
  const screen = all[Math.max(0, Math.min(index, all.length - 1))];
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  strip!.scrollTo({ left: placeOf(screen), behavior: isCalm ? 'instant' : 'smooth' });
}

/** Goes to the next or previous screen, or the other list of the pivot. */
function step(direction: -1 | 1) {
  if (strip) return slideTo(nearest() + direction);
  if (!pivot.length) return;
  const index = pivot.findIndex((option) => option.checked);
  pivot[(index + direction + pivot.length) % pivot.length].click();
}

document.querySelector('[data-phone-back]')?.addEventListener('click', () => {
  // Start is where Back ends.
  if (isHome) return slideTo(0);
  const { navigation } = window as { navigation?: { canGoBack: boolean } };
  const cameFromHere = navigation?.canGoBack ?? document.referrer.startsWith(location.origin);
  if (cameFromHere) history.back();
  else location.assign('/');
});

for (const button of document.querySelectorAll<HTMLElement>('[data-start-step]')) {
  button.addEventListener('click', () => step(Number(button.dataset.startStep) as -1 | 1));
}

document.addEventListener('keydown', (event) => {
  if (!isOn() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if ((event.target as Element).closest('input, dialog, [role="listbox"]')) return;
  if (!strip && !pivot.length) return;
  event.preventDefault();
  step(event.key === 'ArrowRight' ? 1 : -1);
});

// The mouse drags the strip, as a finger does by itself.
strip?.addEventListener('pointerdown', (start) => {
  if (!isOn() || start.pointerType !== 'mouse' || start.button !== 0) return;
  const from = strip.scrollLeft;
  const index = nearest();
  let moved = 0;

  const drag = (event: PointerEvent) => {
    moved = start.clientX - event.clientX;
    if (!strip.hasAttribute('data-dragging')) {
      if (Math.abs(moved) < 8) return;
      strip.setAttribute('data-dragging', '');
      strip.setPointerCapture(start.pointerId);
      getSelection()?.removeAllRanges();
    }
    strip.scrollLeft = from + moved;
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
    slideTo(Math.abs(moved) > 40 ? index + Math.sign(moved) : index);
    // Snapping stays off until it has arrived, or it would jump there.
    setTimeout(() => strip.removeAttribute('data-dragging'), 500);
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
