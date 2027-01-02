/**
 * Swipes with two fingers on a trackpad, for strips that go one place at a time:
 * the photos of iOS 6, and the home screens of HTC Sense.
 */
interface Strip {
  /** How far it is scrolled at each place */
  places: () => number[];
  /** The place where it is, or is heading */
  current: () => number;
  position: () => number;
  width: () => number;
  moveTo: (position: number) => void;
  /** Lets it settle. The speed of a flick is in pixels per millisecond. */
  slideTo: (index: number, speed: number) => void;
  stop: () => void;
  /** How far a slow swipe has to go to count */
  distance: () => number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function trackpadSwipes(strip: Strip) {
  // The trackpad: two fingers sideways to swipe, or a pinch, sent as Ctrl + wheel.
  // It doesn't say when fingers touch or leave, and keeps sending momentum for a
  // second or two. So once a swipe has decided on a place, it is done, and the
  // rest is ignored until the fingers are clearly back.
  const swipe = {
    done: true,
    /** The place it started from; it can reach the ones next to it. */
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

  /** Follows the trackpad, one place per swipe. */
  function follow(dx: number, time: number) {
    const all = strip.places();
    if (startsSwipe(dx, time)) {
      swipe.done = false;
      swipe.from = strip.current();
      swipe.position = strip.position();
      swipe.startedAt = time;
      swipe.direction = Math.sign(dx);
      swipe.peak = swipe.speed;
      swipe.falling = 0;
      strip.stop();
    }
    // The pause has been used up, so that the rest of this swipe isn't a new one.
    if (!swipe.done) swipe.sincePause = Infinity;
    if (swipe.done) return;

    const finish = (index: number, speed = 0) => {
      clearTimeout(restTimer);
      restTimer = 0;
      swipe.done = true;
      swipe.low = Infinity;
      swipe.falling = 0;
      strip.slideTo(clamp(index, 0, all.length - 1), speed);
    };
    const home = all[swipe.from];
    const previous = all[swipe.from - 1] ?? home - strip.width() / 2;
    const next = all[swipe.from + 1] ?? home + strip.width() / 2;
    swipe.position = clamp(swipe.position + dx, previous, next);
    strip.moveTo(swipe.position);

    const moved = swipe.position - home;
    const side = Math.sign(moved);
    const isFlick = swipe.peak > 15 && swipe.falling >= 3 && swipe.speed < swipe.peak * 0.85;
    if (swipe.position === previous || swipe.position === next) {
      finish(swipe.from + side);
    } else if (isFlick) {
      // The fingers have left. Goes on if it was heading there, or is far enough.
      const isOnItsWay = Math.sign(dx) === side;
      finish(swipe.from + (isOnItsWay ? side : 0), swipe.peak / 16);
    } else if (swipe.speed > 0.6 || !restTimer) {
      clearTimeout(restTimer);
      restTimer = window.setTimeout(() => {
        finish(swipe.from + (Math.abs(moved) > strip.distance() ? side : 0));
      }, 180);
    }
  }

  /** Forgets the swipe, as when the strip was put somewhere else. */
  function reset() {
    clearTimeout(restTimer);
    restTimer = 0;
    swipe.done = true;
  }

  return { swipe, startsSwipe, follow, reset };
}
