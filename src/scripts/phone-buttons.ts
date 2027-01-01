/** Presses of the buttons on the edges of the drawn iPhone. */
const viewer = document.querySelector<HTMLDialogElement>('[data-viewer]');

/**
 * Behind an open photo the buttons can't be clicked, but the photo's dialog
 * gets the click, so then this goes by its place.
 */
export function isOn(element: HTMLElement, event: MouseEvent) {
  if (element.contains(event.target as Node)) return true;
  if (!viewer?.open || event.target !== viewer) return false;
  const { left, right, top, bottom } = element.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  return x > left && x < right && y > top && y < bottom;
}

interface Options {
  press: (byKeyboard: boolean) => void;
  /** Repeats while the button is held down. */
  repeats?: boolean;
}

/** Nothing else on the page notices: a list stays open, and focus where it is. */
export function phoneButton(button: HTMLElement, { press, repeats }: Options) {
  let timer = 0;
  let hasRepeated = false;

  const release = () => {
    button.removeAttribute('data-pressed');
    clearInterval(timer);
    timer = 0;
  };
  const repeat = () => {
    hasRepeated = true;
    press(false);
  };

  addEventListener(
    'pointerdown',
    (event) => {
      if (!isOn(button, event)) return;
      event.stopPropagation();
      if (event.button !== 0) return;
      button.setAttribute('data-pressed', '');
      hasRepeated = false;
      if (!repeats) return;
      clearInterval(timer);
      timer = window.setTimeout(() => {
        repeat();
        timer = window.setInterval(repeat, 110);
      }, 500);
    },
    { capture: true },
  );
  addEventListener(
    'mousedown',
    (event) => {
      if (!isOn(button, event)) return;
      event.stopPropagation();
      event.preventDefault();
    },
    { capture: true },
  );
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, release, { capture: true });
  // A long press on a phone would open a menu.
  button.addEventListener('contextmenu', (event) => event.preventDefault());

  addEventListener(
    'click',
    (event) => {
      if (!isOn(button, event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!hasRepeated || event.detail === 0) press(event.detail === 0);
      hasRepeated = false;
    },
    { capture: true },
  );
}
