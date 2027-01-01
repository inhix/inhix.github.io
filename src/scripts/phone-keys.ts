/**
 * The keys of the Nokia: Up and Down move through what can be opened on the
 * screen and scroll past text, Select opens it, and C goes back.
 */
const keys = document.querySelector<HTMLElement>('[data-phone-keys]');
const lcd = document.querySelector<HTMLElement>('.page');

if (keys && lcd) {
  let picked: HTMLElement | undefined;

  const items = () =>
    [...lcd.querySelectorAll<HTMLElement>('a[href], button')].filter(
      (item) => item.getClientRects().length && !item.closest('dialog'),
    );

  /** The row that stands out before any key is pressed */
  const first = () => items().find((item) => item.matches('.actions a, .post-list a, .album'));

  function pick(item: HTMLElement | undefined) {
    picked?.removeAttribute('data-picked');
    picked = item;
    item?.setAttribute('data-picked', '');
  }

  /** The whole row, where the item is only its title. */
  const row = (item: HTMLElement) => item.closest<HTMLElement>('li') ?? item;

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

  const actions: Record<string, () => void> = {
    up: () => move(-1),
    down: () => move(1),
    select: () => (picked ?? first())?.click(),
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
      const area = keys.getBoundingClientRect();
      if (!area.width || event.clientY < area.top || event.clientY > area.bottom) return;
      event.stopImmediatePropagation();
      const key = [...keys.querySelectorAll<HTMLElement>('[data-key]')].find((button) => {
        const { left, right, top, bottom } = button.getBoundingClientRect();
        return event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
      });
      if (key) viewer.querySelector<HTMLElement>(viewerButtons[key.dataset.key!])?.click();
    },
    { capture: true },
  );
}

export {};
