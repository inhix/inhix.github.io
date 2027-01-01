/**
 * Swiping and zooming a photo with fingers, a mouse or a trackpad.
 * A theme that sets --slides: 1 shows the photos as a strip that follows the
 * swipe. In the other themes, a swipe changes the photo at its end.
 */
interface Options {
  step: (offset: -1 | 1) => void;
  /** The strip has moved on to this photo. */
  scrolledTo: (index: number) => void;
  /** A single tap or click on the photo. */
  tap: () => void;
}

/** Safari's own event for pinching on a trackpad. */
interface GestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

interface Point {
  x: number;
  y: number;
}

const maxScale = 4;
const tapScale = 2.5;
const duration = 280;
const doubleTapTime = 300;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function photoGestures(stage: HTMLElement, options: Options) {
  let scale = 1;
  let x = 0;
  let y = 0;
  let animationFrame = 0;
  /** Where the strip is heading while it slides into place */
  let heading: number | undefined;

  // The trackpad: two fingers sideways to swipe, or a pinch, sent as Ctrl + wheel.
  // It doesn't say when fingers touch or leave, and keeps sending momentum for a
  // second or two. So once a swipe has decided on a photo, it is done, and the
  // rest is ignored until the fingers are clearly back.
  const swipe = {
    done: true,
    /** The photo it started from; it can reach the ones next to it. */
    from: 0,
    position: 0,
    startedAt: 0,
    lastAt: 0,
    direction: 0,
    speed: 0,
    size: 0,
    peak: 0,
    /** How many steps in a row were slower, or faster */
    falling: 0,
    rising: 0,
    /** The slowest its momentum got, once it was done */
    low: Infinity,
    /** Movement since the last pause */
    sincePause: Infinity,
  };
  let restTimer = 0;

  const slides = () => getComputedStyle(stage).getPropertyValue('--slides').trim() === '1';
  const frames = () => [...stage.querySelectorAll<HTMLElement>('.viewer__frame')];
  const currentFrame = () => stage.querySelector<HTMLElement>('[data-current]');
  const picture = () => (currentFrame() ?? stage).firstElementChild as HTMLElement | SVGElement;

  /** The photo closest to the middle of the strip */
  function nearest() {
    let best = 0;
    let bestDistance = Infinity;
    frames().forEach((frame, index) => {
      const away = Math.abs(frame.offsetLeft - stage.scrollLeft);
      if (away >= bestDistance) return;
      best = index;
      bestDistance = away;
    });
    return best;
  }

  function paint(animated = false) {
    stage.toggleAttribute('data-animated', animated);
    stage.toggleAttribute('data-magnified', scale > 1);
    picture().style.translate = `${x}px ${y}px`;
    picture().style.scale = String(scale);
  }

  function animate() {
    stage.getBoundingClientRect(); // Settles the starting point, so the browser animates from it.
    paint(true);
  }

  function stopSliding() {
    cancelAnimationFrame(animationFrame);
    heading = undefined;
  }

  /** Slides the strip to a photo. */
  function slideTo(index: number) {
    const from = stage.scrollLeft;
    const distanceLeft = frames()[index].offsetLeft - from;
    const startedAt = performance.now();
    const length = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : duration;
    if (x) {
      x = 0;
      animate();
    }
    heading = index;
    const move = (now: number) => {
      const progress = clamp((now - startedAt) / length, 0, 1);
      stage.scrollLeft = from + distanceLeft * (1 - (1 - progress) ** 3);
      if (progress < 1) animationFrame = requestAnimationFrame(move);
      else stopSliding();
    };
    animationFrame = requestAnimationFrame(move);
  }

  /** Back to the whole photo, in its place. */
  function reset() {
    stopSliding();
    clearTimeout(restTimer);
    restTimer = 0;
    swipe.done = true;
    scale = 1;
    x = 0;
    y = 0;
    if (stage.firstElementChild) paint();
    const frame = currentFrame();
    if (frame) stage.scrollLeft = frame.offsetLeft;
  }

  /** Keeps an enlarged photo from being dragged out of view. */
  function keepInside() {
    const { width, height } = getComputedStyle(picture());
    const maxX = Math.max(0, (parseFloat(width) * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (parseFloat(height) * scale - stage.clientHeight) / 2);
    x = clamp(x, -maxX, maxX);
    y = clamp(y, -maxY, maxY);
  }

  /** Zooms while the spot under the fingers or the pointer stays put. */
  function zoomTo(wanted: number, at: Point) {
    const next = clamp(wanted, 1, maxScale);
    const { left, top, width, height } = stage.getBoundingClientRect();
    const spot = { x: at.x - left - width / 2, y: at.y - top - height / 2 };
    x = spot.x - ((spot.x - x) * next) / scale;
    y = spot.y - ((spot.y - y) * next) / scale;
    scale = next;
    keepInside();
  }

  /** Puts the strip somewhere, stretching it a little past its ends. */
  function moveTo(wanted: number) {
    const end = stage.scrollWidth - stage.clientWidth;
    stage.scrollLeft = wanted;
    x = (clamp(wanted, 0, end) - wanted) / 3;
    paint();
  }

  /** Ends a drag: on to another photo, or back to this one with 0. */
  function endDrag(direction: -1 | 0 | 1) {
    if (slides()) {
      slideTo(clamp(start.index + direction, 0, frames().length - 1));
    } else if (direction) {
      options.step(direction);
    }
  }

  const swipeDistance = () => (slides() ? stage.clientWidth / 4 : 40);

  // Fingers and the mouse
  const pointers = new Map<number, Point>();
  let start = { points: [] as Point[], scale, x, y, scroll: 0, index: 0 };
  let startTime = 0;
  let moved = false;
  /** The strip was still sliding, or is being dragged. */
  let holding = false;
  let pinched = false;
  let lastTap: (Point & { time: number }) | undefined;
  let tapTimer = 0;

  const begin = () => {
    const index = heading ?? nearest();
    start = { points: [...pointers.values()], scale, x, y, scroll: stage.scrollLeft, index };
  };

  function tapped(event: PointerEvent) {
    const point = { x: event.clientX, y: event.clientY };
    clearTimeout(tapTimer);
    if (lastTap && event.timeStamp - lastTap.time < doubleTapTime && distance(lastTap, point) < 30) {
      lastTap = undefined;
      zoomTo(scale > 1 ? 1 : tapScale, point);
      animate();
    } else {
      lastTap = { ...point, time: event.timeStamp };
      // Waits, in case this is the first half of a double tap.
      tapTimer = window.setTimeout(options.tap, doubleTapTime);
    }
  }

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointers.size === 2) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      startTime = event.timeStamp;
      moved = false;
      pinched = false;
    } else {
      moved = true;
      pinched = true;
      if (scale === 1) reset();
    }
    begin();
    if (slides() && scale === 1 && pointers.size === 1) {
      holding = heading !== undefined;
      stopSliding();
    }
  });

  stage.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const [first, second] = pointers.values();

    if (second) {
      const from = middle(start.points[0], start.points[1]);
      const to = middle(first, second);
      ({ scale, x, y } = start);
      zoomTo((start.scale * distance(first, second)) / Math.max(1, distance(start.points[0], start.points[1])), from);
      x += to.x - from.x;
      y += to.y - from.y;
      keepInside();
      paint();
      return;
    }

    const dx = first.x - start.points[0].x;
    const dy = first.y - start.points[0].y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true;
    if (scale > 1) {
      x = start.x + dx;
      y = start.y + dy;
      keepInside();
      paint();
    } else if (!pinched && slides() && (holding || Math.abs(dx) > Math.abs(dy))) {
      holding = true;
      moveTo(start.scroll - dx);
    }
  });

  stage.addEventListener('pointerup', (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size) {
      begin(); // One finger of a pinch is still down, and can drag the photo.
      return;
    }
    if (!moved && holding) {
      endDrag(0); // Only caught the strip and let go.
    } else if (!moved) {
      tapped(event);
    } else if (scale === 1 && !pinched) {
      const dx = event.clientX - start.points[0].x;
      const dy = event.clientY - start.points[0].y;
      const isFlick = Math.abs(dx) > 20 && Math.abs(dx) / (event.timeStamp - startTime) > 0.5;
      const isSwipe = Math.abs(dx) > Math.abs(dy) && (Math.abs(dx) > swipeDistance() || isFlick);
      endDrag(isSwipe ? (dx < 0 ? 1 : -1) : 0);
    }
  });

  stage.addEventListener('pointercancel', (event) => {
    if (pointers.delete(event.pointerId) && scale === 1) endDrag(0);
  });

  // Browsers would otherwise drag a copy of the picture.
  stage.addEventListener('dragstart', (event) => event.preventDefault());

  /** Keeps track of the swipe, and tells whether this step starts a new one. */
  function startsSwipe(dx: number, time: number) {
    const wait = time - swipe.lastAt;
    const size = Math.abs(dx);
    // Per 16 ms, because a busy browser sends several steps as one.
    const speed = (size * 16) / clamp(wait, 16, 400);
    // After a stutter the momentum goes on about as before: with a step of the same
    // size that came late, or with all the missed ones merged into a large one.
    const isSameSize = swipe.size > 1 && size > swipe.size * 0.6 && size <= swipe.size + 1;
    const isStutter = isSameSize || (swipe.speed > 3 && speed > swipe.speed / 2);
    swipe.rising = speed > swipe.speed ? swipe.rising + 1 : 0;
    swipe.falling = speed < swipe.speed ? swipe.falling + 1 : speed > swipe.speed * 1.1 ? 0 : swipe.falling;
    swipe.speed = speed;
    swipe.size = size;
    swipe.lastAt = time;
    swipe.peak = Math.max(swipe.peak, speed);
    // By size, because a short hiccup makes the speed look lower than it is.
    if (swipe.done && swipe.falling >= 6) swipe.low = Math.min(swipe.low, size);
    swipe.sincePause = wait > 100 && !isStutter ? size : swipe.sincePause + size;
    if (!swipe.done) return false;

    // Momentum only fades, and ends in single pixels further and further apart.
    // A push only counts after that, or fingers still speeding up would be one.
    const age = time - swipe.startedAt;
    const afterPause = swipe.sincePause < 200 && (size >= 3 || swipe.sincePause > 80);
    const pushed = age > 200 && swipe.rising >= 2 && speed > swipe.low * 2 + 6 && size > swipe.low * 2 + 4;
    const turned = age > 150 && speed > 4 && Math.sign(dx) !== swipe.direction;
    const afterRest = wait > 1000 || (wait > 400 && size > 1);
    return afterRest || afterPause || pushed || turned;
  }

  /** Follows the trackpad, one photo per swipe. */
  function swipeStrip(dx: number, time: number) {
    const all = frames();
    if (startsSwipe(dx, time)) {
      swipe.done = false;
      swipe.from = heading ?? nearest();
      swipe.position = stage.scrollLeft;
      swipe.startedAt = time;
      swipe.direction = Math.sign(dx);
      swipe.peak = swipe.speed;
      swipe.falling = 0;
      stopSliding();
    }
    // The pause has been used up, so that the rest of this swipe isn't a new one.
    if (!swipe.done) swipe.sincePause = Infinity;
    if (swipe.done) return;

    const finish = (index: number) => {
      clearTimeout(restTimer);
      restTimer = 0;
      swipe.done = true;
      swipe.low = Infinity;
      swipe.falling = 0;
      slideTo(clamp(index, 0, all.length - 1));
    };
    const home = all[swipe.from].offsetLeft;
    const previous = all[swipe.from - 1]?.offsetLeft ?? home - stage.clientWidth / 2;
    const next = all[swipe.from + 1]?.offsetLeft ?? home + stage.clientWidth / 2;
    swipe.position = clamp(swipe.position + dx, previous, next);
    moveTo(swipe.position);

    const moved = swipe.position - home;
    const side = Math.sign(moved);
    const isFlick = swipe.peak > 15 && swipe.falling >= 3 && swipe.speed < swipe.peak * 0.85;
    if (swipe.position === previous || swipe.position === next) {
      finish(swipe.from + side);
    } else if (isFlick) {
      // The fingers have left. Goes on if it was heading there, or is far enough.
      const isOnItsWay = Math.sign(dx) === side;
      finish(swipe.from + (isOnItsWay ? side : 0));
    } else if (swipe.speed > 0.6 || !restTimer) {
      clearTimeout(restTimer);
      restTimer = window.setTimeout(() => {
        finish(swipe.from + (Math.abs(moved) > swipeDistance() ? side : 0));
      }, 180);
    }
  }

  let wheelX = 0;
  let wheelTimer = 0;

  stage.addEventListener(
    'wheel',
    (event) => {
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      event.preventDefault(); // Also keeps the browser from going back a page.

      if (event.ctrlKey) {
        if (scale === 1) reset();
        zoomTo(scale * Math.exp(clamp(dy, -30, 30) * -0.01), { x: event.clientX, y: event.clientY });
        paint();
        return;
      }
      if (scale > 1) {
        x -= dx;
        y -= dy;
        keepInside();
        paint();
        return;
      }
      if (pointers.size || !dx || (Math.abs(dx) <= Math.abs(dy) && swipe.done && !wheelX)) return;
      if (slides()) {
        swipeStrip(dx, event.timeStamp);
        return;
      }

      if (startsSwipe(dx, event.timeStamp)) {
        swipe.done = false;
        swipe.startedAt = event.timeStamp;
        swipe.direction = Math.sign(dx);
        swipe.peak = swipe.speed;
          wheelX = 0;
      }
      if (swipe.done) return;
      swipe.sincePause = Infinity;
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        swipe.done = true;
        wheelX = 0;
      }, 150);
      wheelX += dx;
      if (Math.abs(wheelX) > swipeDistance()) {
        options.step(wheelX > 0 ? 1 : -1);
        wheelX = 0;
        swipe.done = true;
        swipe.low = Infinity;
        swipe.falling = 0;
      }
    },
    { passive: false },
  );

  // The same pinch in Safari. On an iPhone it comes on top of the fingers above.
  let gestureScale = 1;
  stage.addEventListener('gesturestart', (event) => {
    event.preventDefault();
    if (scale === 1 && !pointers.size) reset();
    gestureScale = scale;
  });
  stage.addEventListener('gesturechange', (event) => {
    event.preventDefault();
    if (pointers.size) return;
    const gesture = event as GestureEvent;
    zoomTo(gestureScale * gesture.scale, { x: gesture.clientX, y: gesture.clientY });
    paint();
  });

  stage.addEventListener('scroll', () => {
    if (scale === 1 && slides()) options.scrolledTo(nearest());
  });

  // The photo's size changes with the window, so start over.
  new ResizeObserver(() => {
    if (!pointers.size) reset();
  }).observe(stage);

  return { reset, slides };
}
