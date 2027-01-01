/**
 * Winamp's spectrum analyser, without the music: a made-up song decides how
 * loud each bar is. As in Winamp, bars jump up and fall at a steady speed,
 * and the peaks above them wait a moment before they drop.
 */
const BARS = 19;
const ROWS = 16;
const BEATS_PER_SECOND = 80 / 60;
/**
 * In rows per second, and for the peaks per second again. Slower than in
 * Winamp, to be calm beside text.
 */
const BAR_RISE = 70;
const BAR_FALL = 15;
const PEAK_PULL = 9;
const PEAK_WAIT = 0.5;

/** From 0 to 1, always the same for the same numbers */
function random(a: number, b = 0) {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** How much of a sound around one bar reaches another */
const near = (bar: number, center: number, width: number) => Math.exp(-(((bar - center) / width) ** 2));

/** How loud a bar is, from 0 to about 1. Low notes are on the left. */
function loudness(bar: number, seconds: number) {
  const beat = seconds * BEATS_PER_SECOND;
  const inBeat = beat % 1;
  const eighth = Math.floor(beat * 2);
  const inEighth = (beat * 2) % 1;
  const sixteenth = Math.floor(beat * 4);
  const inSixteenth = (beat * 4) % 1;
  const isBreak = beat % 32 >= 28; // The drums rest before each new part.

  const kick = isBreak ? 0 : Math.exp(-5 * inBeat) * near(bar, 1, 2.2);
  const snare = Math.floor(beat) % 2 && !isBreak ? 0.75 * Math.exp(-6 * inBeat) * near(bar, 9, 5.5) : 0;
  const hat = (eighth % 2 ? 0.6 : 0.3) * Math.exp(-7 * inEighth) * near(bar, 16.5, 2.6);
  const bass = 0.7 * Math.exp(-2 * inEighth) * near(bar, 2 + 3 * random(eighth % 16, 1), 1.4);
  // The tune repeats every four beats and changes every sixteen.
  const note = (sixteenth % 16) + 16 * (Math.floor(beat / 16) % 4);
  const pitch = 5 + 7 * random(note, 2);
  const tune =
    random(note, 3) > 0.35 ? Math.exp(-2.5 * inSixteenth) * (0.8 * near(bar, pitch, 1.1) + 0.5 * near(bar, pitch + 4, 1)) : 0;
  const hiss = 0.04 + 0.14 * random(Math.floor(seconds * 9), bar);

  return Math.max(kick, snare, hat, bass, tune) * (0.85 + 0.3 * random(Math.floor(seconds * 9), bar + 50)) + hiss;
}

/** Winamp's own, from the bottom row up */
const COLORS = [
  '#188408', '#299400', '#319c08', '#39b510', '#32be10', '#29ce10', '#94de21', '#bdde29',
  '#d6b521', '#dea518', '#c67b08', '#d67300', '#d66600', '#d65a00', '#ce2910', '#ef3110',
];

const button = document.querySelector<HTMLButtonElement>('[data-analyser]');
const context = button?.querySelector('canvas')?.getContext('2d');

if (button && context) {
  const bars = Array.from({ length: BARS }, () => ({ level: 0, peak: 0, speed: 0, wait: 0 }));
  let seconds = 0;
  let last = 0;
  let frame = 0;
  let isVisible = false;
  let isPaused = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function advance(step: number) {
    seconds += step;
    bars.forEach((bar, i) => {
      const target = Math.min(1.35 * loudness(i, seconds), 1) * ROWS; // Louder, as slow bars don't get all the way
      bar.level = Math.max(Math.min(target, bar.level + BAR_RISE * step), bar.level - BAR_FALL * step, 0);
      if (bar.level >= bar.peak) {
        bar.peak = bar.level;
        bar.speed = 0;
        bar.wait = PEAK_WAIT;
      } else if (bar.wait > 0) {
        bar.wait -= step;
      } else {
        bar.speed += PEAK_PULL * step;
        bar.peak = Math.max(bar.peak - bar.speed * step, bar.level);
      }
    });
  }

  function draw() {
    context!.clearRect(0, 0, 76, 32);
    bars.forEach(({ level, peak }, i) => {
      const rows = Math.round(level);
      for (let row = 0; row < rows; row++) {
        context!.fillStyle = COLORS[row];
        context!.fillRect(i * 4, 30 - row * 2, 3, 1);
      }
      context!.fillStyle = '#969696';
      context!.fillRect(i * 4, 30 - Math.min(Math.round(peak), ROWS - 1) * 2, 3, 1);
    });
  }

  function tick(now: number) {
    // After a pause or in a hidden tab, go on from where it was.
    advance(Math.min((now - last) / 1000, 0.05));
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function update() {
    cancelAnimationFrame(frame);
    button!.setAttribute('aria-label', `${isPaused ? 'Play' : 'Pause'} the spectrum analyser`);
    if (isPaused || !isVisible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  button.addEventListener('click', () => {
    isPaused = !isPaused;
    update();
  });

  // Also notices when another theme hides it, so it only works when seen.
  new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    update();
  }).observe(button);

  // Something to look at where it doesn't move by itself
  for (let i = 0; i < 40; i++) advance(0.025);
  draw();
  update();
}
