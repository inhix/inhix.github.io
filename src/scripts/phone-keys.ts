/**
 * The keys of the Nokia: Up and Down move through what can be opened on the
 * screen and scroll past text, Select opens it, C goes back,
 * and # returns to the top. The mouse and the Tab key pick from the same rows.
 */
const keys = document.querySelector<HTMLElement>('[data-phone-keys]');
const lcd = document.querySelector<HTMLElement>('.page');

if (keys && lcd) {
  let picked: HTMLElement | undefined;

  /** In the order on the screen, where featured posts come first */
  const items = () => {
    const all = [...lcd.querySelectorAll<HTMLElement>('a[href], button, .comments__field')].filter(
      (item) => item.getClientRects().length && !item.closest('dialog'),
    );
    const isPost = (item: HTMLElement) => item.matches('.post-list a');
    const top = (item: HTMLElement) => item.getBoundingClientRect().top;
    const posts = all.filter(isPost).sort((a, b) => top(a) - top(b));
    return all.map((item) => (isPost(item) ? posts.shift()! : item));
  };

  /** The row that stands out before any key is pressed */
  const first = () => items().find((item) => item.matches('.actions a, .post-list a, .album'));

  function pick(item: HTMLElement | undefined) {
    picked?.removeAttribute('data-picked');
    picked = item;
    item?.setAttribute('data-picked', '');
  }

  /** The whole row, where the item is only its title. A comment has more to pick, and its replies inside. */
  const row = (item: HTMLElement) => item.closest<HTMLElement>('li:not(.comment)') ?? item;

  function isOnScreen(item: HTMLElement) {
    const { top, bottom } = item.getBoundingClientRect();
    const area = lcd!.getBoundingClientRect();
    return bottom > area.top && top < area.bottom;
  }

  function move(step: -1 | 1) {
    const all = items();
    const from = picked && isOnScreen(picked) ? picked : undefined;
    const atStart = lcd!.scrollTop <= 1;
    const atEnd = lcd!.scrollTop + lcd!.clientHeight >= lcd!.scrollHeight - 1;
    const start = from ?? (atStart && !picked ? first() : undefined);

    let next: HTMLElement | undefined;
    if (start) next = all[all.indexOf(start) + step];
    else next = (step > 0 ? all : all.toReversed()).find(isOnScreen);

    // Long texts scroll by until the next item is near.
    const page = lcd!.clientHeight * 0.6;
    if (next) {
      const area = lcd!.getBoundingClientRect();
      const { top, bottom } = row(next).getBoundingClientRect();
      const away = step > 0 ? bottom - area.bottom : area.top - top;
      if (away > page) next = undefined;
      else {
        pick(next);
        // Only the screen scrolls, never the page around the phone.
        const margin = 24;
        if (bottom > area.bottom - margin) lcd!.scrollTop += bottom - area.bottom + margin;
        else if (top < area.top + margin) lcd!.scrollTop -= area.top + margin - top;
        return;
      }
    }
    if (step > 0 ? !atEnd : !atStart) {
      lcd!.scrollTop += page * step;
      return;
    }
    // Menus went round from the last row to the first.
    if (!all.length) return;
    pick(step > 0 ? all[0] : all.at(-1));
    lcd!.scrollTop = step > 0 ? 0 : lcd!.scrollHeight;
  }

  /** The mouse and the Tab key move the same highlight, which stays where they leave it. */
  function pickFrom(target: EventTarget | null) {
    // The keys are only there on the Nokia.
    if (!(target instanceof Element) || getComputedStyle(keys!).display === 'none') return;
    const all = items();
    const inRow = target.closest('li');
    const item = all.find((each) => each.contains(target)) ?? all.find((each) => inRow && row(each) === inRow);
    if (item && item !== picked) pick(item);
  }
  // Not pointerover, which also fires when the keys scroll the rows under a still mouse.
  lcd.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') pickFrom(event.target);
  });
  lcd.addEventListener('focusin', (event) => {
    if ((event.target as Element).matches(':focus-visible')) pickFrom(event.target);
  });

  const actions: Record<string, () => void> = {
    up: () => move(-1),
    down: () => move(1),
    top: () => {
      pick(undefined);
      lcd.scrollTop = 0;
    },
    select: () => {
      const item = picked ?? first();
      if (item?.matches('.comments__field')) item.focus();
      else item?.click();
    },
    // Every full page knows where its cross leads, even where it is hidden.
    back: () => document.querySelector<HTMLElement>('.panel--full .panel__control--close')?.click(),
  };

  keys.addEventListener('click', (event) => {
    const key = (event.target as Element).closest<HTMLElement>('[data-key]');
    if (key) actions[key.dataset.key!]();
  });

  /*
   * An open photo viewer blocks the page below it, so presses on the keys land
   * on the viewer, which would take them for clicks beside it.
   */
  const viewer = document.querySelector<HTMLDialogElement>('[data-viewer]');
  const viewerButtons: Record<string, string> = {
    up: '[data-viewer-step="-1"]',
    down: '[data-viewer-step="1"]',
    select: '[data-viewer-step="1"]',
    back: '[data-viewer-close]',
  };
  viewer?.addEventListener(
    'click',
    (event) => {
      if (event.target !== viewer) return;
      const key = [...keys.querySelectorAll<HTMLElement>('[data-key]')].find((button) => {
        const { left, right, top, bottom, width } = button.getBoundingClientRect();
        return width && event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
      });
      if (!key) return;
      event.stopImmediatePropagation();
      viewer.querySelector<HTMLElement>(viewerButtons[key.dataset.key!])?.click();
    },
    { capture: true },
  );
}

export {};
