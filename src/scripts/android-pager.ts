/**
 * Screens side by side that follow a finger, the mouse or a trackpad, and
 * settle with the timing of Android 4.2: the home screens and the blog's two
 * lists in HTC Sense. While they move, the area has data-moving.
 */
import { trackpadSwipes } from './trackpad';

interface Pages {
  /** What can be swiped */
  area: HTMLElement;
  isOn: () => boolean;
  /** How many there are */
  count: number;
  /** The one that is open */
  current: () => number;
  width: () => number;
  /** In pixels from the first one */
  position: () => number;
  moveTo: (position: number) => void;
  /** Before they start to move */
  onStart?: () => void;
  /** When one of them is in its place */
  onSettle?: (index: number) => void;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
const isCalm = matchMedia('(prefers-reduced-motion: reduce)');

export function androidPager({ area, isOn, count, current, width, position, moveTo, onStart, onSettle }: Pages) {
  let frame = 0;
  /** Where they are heading while they slide */
  let heading: number | undefined;
  let isHeld = false;

  /** One of Android's own pixels, of which the HTC One was 360 wide */
  const unit = () => width() / 360;

  function start() {
    if (area.hasAttribute('data-moving')) return;
    onStart?.();
    area.setAttribute('data-moving', '');
  }

  function stop() {
    cancelAnimationFrame(frame);
    heading = undefined;
  }

  function settle(index: number) {
    stop();
    area.removeAttribute('data-moving');
    onSettle?.(index);
  }

  /**
   * Off quickly, with a long soft stop. After a flick, whose speed is in pixels
   * per millisecond, it takes less time.
   */
  function slideTo(index: number, { speed = 0, isInstant = isCalm.matches } = {}) {
    stop();
    start();
    const from = position();
    const to = index * width();
    if (isInstant || Math.abs(to - from) < 1) {
      moveTo(to);
      return settle(index);
    }
    let duration = 550;
    if (speed) {
      const influence = Math.sin((Math.min(1, Math.abs(to - from) / width()) - 0.5) * 0.15 * Math.PI);
      duration = Math.min(750, (4 * (width() / 2) * (1 + influence)) / Math.max(speed, 1.5 * unit()));
    }
    const startedAt = performance.now();
    heading = index;
    const move = (now: number) => {
      const progress = clamp((now - startedAt) / duration, 0, 1);
      moveTo(to - (to - from) * (1 - progress) ** 5);
      if (progress < 1) frame = requestAnimationFrame(move);
      else settle(index);
    };
    frame = requestAnimationFrame(move);
  }

  // A finger or the mouse takes hold of them, and lets them go again.
  area.addEventListener('pointerdown', (down) => {
    if (!isOn() || isHeld || !down.isPrimary || down.button !== 0) return;
    isHeld = true;
    const before = heading ?? current();
    // Also while they still slide, and then they stay under the finger.
    const isCaught = heading !== undefined;
    stop();
    const from = isCaught ? position() : before * width();
    const points = [{ x: down.clientX, time: down.timeStamp }];
    let origin = down.clientX;
    let isDragged = false;

    const drag = (event: PointerEvent) => {
      if (event.pointerId !== down.pointerId) return;
      const { clientX: x, timeStamp: time } = event;
      points.push({ x, time });
      while (points.length > 2 && time - points[0].time > 80) points.shift();
      if (!isDragged) {
        const distance = Math.abs(x - down.clientX);
        if (distance < 8 || distance < Math.abs(event.clientY - down.clientY)) return;
        isDragged = true;
        origin = x; // So they don't jump.
        start();
        area.setPointerCapture(down.pointerId);
      }
      moveTo(clamp(from + origin - x, 0, (count - 1) * width()));
    };
    const drop = (event: PointerEvent) => {
      if (event.pointerId !== down.pointerId) return;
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
      if (!isDragged || event.type === 'pointercancel') return slideTo(before);
      const moved = down.clientX - event.clientX;
      const next = (direction: number) => clamp(before + Math.sign(direction), 0, count - 1);
      // Held still at the end, it isn't a flick.
      const speed = (points[0].x - event.clientX) / Math.max(1, event.timeStamp - points[0].time);
      const isFlick = Math.abs(moved) > 25 * unit() && Math.abs(speed) > 0.5 * unit();
      // One back against the way it was dragged only returns.
      const isReturn = isFlick && Math.sign(speed) !== Math.sign(moved) && Math.abs(moved) > width() * 0.33;
      if (isFlick) slideTo(isReturn ? before : next(speed), { speed: Math.abs(speed) });
      else slideTo(Math.abs(moved) > width() * 0.4 ? next(moved) : before);
    };
    addEventListener('pointermove', drag);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
  });
  area.addEventListener('dragstart', (event) => isOn() && event.preventDefault());

  const trackpad = trackpadSwipes({
    places: () => Array.from({ length: count }, (_, index) => index * width()),
    current: () => heading ?? current(),
    position,
    width,
    moveTo: (wanted) => {
      start();
      moveTo(clamp(wanted, 0, (count - 1) * width()));
    },
    slideTo: (index, speed) => slideTo(index, { speed }),
    stop,
    distance: () => width() / 4,
  });
  area.addEventListener(
    'wheel',
    (event) => {
      if (!isOn() || event.ctrlKey) return;
      const isSideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (!isSideways && trackpad.swipe.done) return;
      event.preventDefault(); // Also keeps the browser from going back a page.
      if (event.deltaX && !isHeld) trackpad.follow(event.deltaX * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1), event.timeStamp);
    },
    { passive: false },
  );

  /** Puts one in its place at once, whatever was going on. */
  function jumpTo(index: number) {
    trackpad.reset();
    slideTo(index, { isInstant: true });
  }

  return { slideTo, jumpTo };
}
