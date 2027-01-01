/** How the iOS 6 theme opens and closes apps that are part of the home page. */
const root = document.documentElement;

/**
 * Nothing on the page can be tapped while it animates, so an early tap ends
 * the animation and then goes to whatever is under it.
 */
function catchTaps(transition: ViewTransition) {
  const onDown = (event: PointerEvent) => {
    event.stopPropagation();
    event.preventDefault(); // Keeps focus in the list, which closes without it.
    transition.skipTransition();
    const onClick = ({ target, clientX, clientY }: MouseEvent) => {
      if (target !== root) return;
      document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('a, button, [role="option"]')?.click();
    };
    addEventListener('click', onClick, { once: true });
  };
  addEventListener('pointerdown', onDown, { capture: true, once: true });
  transition.finished.finally(() => removeEventListener('pointerdown', onDown, { capture: true }));
}

/** Makes a change while zooming an app in or out, where the theme does that. */
export function zoom(type: 'open-app' | 'close-app', update: () => void) {
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (root.dataset.theme !== 'ios6' || isCalm || !document.startViewTransition) return update();
  const run = () => {
    update();
    if (type === 'open-app') return;
    // Off and on again, so the icons fly in every time.
    delete root.dataset.returned;
    void root.offsetWidth;
    root.dataset.returned = '';
  };
  try {
    catchTaps(document.startViewTransition({ update: run, types: [type] }));
  } catch {
    update(); // Browsers that don't know types yet
  }
}
