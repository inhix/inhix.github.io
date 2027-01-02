/**
 * Posts and categories in the blog of HTC Sense 5. They are two lists with one
 * shown at a time; while they move, both are there, and the names above them
 * move along. Each list keeps how far it was scrolled.
 */
import { androidPager } from './android-pager';

const options = [...document.querySelectorAll<HTMLInputElement>('[data-view-switch] input')];
const panel = options[0]?.closest<HTMLElement>('.panel');
if (panel) start(panel);

function start(panel: HTMLElement) {
  const page = panel.closest<HTMLElement>('.page')!;
  const lists = [panel.querySelector<HTMLElement>('.post-list')!, panel.querySelector<HTMLElement>('.blog-column')!];
  const names = options.map((option) => option.parentElement!);
  const isOn = () => document.documentElement.dataset.theme === 'sense5';
  const current = () => options.findIndex((option) => option.checked);
  /** How far each list was scrolled when it left */
  const scrolled = [0, 0];
  /** How far each name moves from the first list to the second */
  let ways = [0, 0];
  let slide = current();
  let isOwnChange = false;

  const lefts = () => names.map((name) => name.getBoundingClientRect().left);

  function moveTo(position: number) {
    slide = position / panel.clientWidth;
    panel.style.setProperty('--slide', String(slide));
    names.forEach((name, index) => {
      // Where it is now belongs to the list that is still chosen.
      name.style.translate = `${(slide - current()) * ways[index]}px`;
      name.style.setProperty('--lit', String(1 - Math.abs(slide - index)));
    });
  }

  const pager = androidPager({
    area: panel,
    isOn,
    count: 2,
    current,
    width: () => panel.clientWidth,
    position: () => slide * panel.clientWidth,
    moveTo,
    onStart() {
      const index = current();
      slide = index;
      // Measures the names as they will be, before anything is drawn. With a
      // shorter list the page would forget how far it was scrolled.
      const { scrollTop } = page;
      const here = lefts();
      options[1 - index].checked = true;
      const there = lefts();
      options[index].checked = true;
      page.scrollTop = scrollTop;
      ways = here.map((left, place) => (there[place] - left) * (index ? -1 : 1));
      const top = lists[index].getBoundingClientRect().top - panel.getBoundingClientRect().top;
      panel.style.setProperty('--entering-top', `${top + scrollTop - scrolled[1 - index]}px`);
      moveTo(index * panel.clientWidth);
      getSelection()?.removeAllRanges();
    },
    onSettle(index) {
      for (const name of names) name.removeAttribute('style');
      panel.style.removeProperty('--slide');
      panel.style.removeProperty('--entering-top');
      slide = index;
      const before = current();
      if (index === before) return;
      scrolled[before] = page.scrollTop;
      options[index].checked = true;
      page.scrollTop = scrolled[index];
      // So the address remembers it.
      isOwnChange = true;
      options[index].dispatchEvent(new Event('change', { bubbles: true }));
      isOwnChange = false;
    },
  });

  // A tap on a name, or a key, slides there too.
  for (const [index, option] of options.entries()) {
    option.addEventListener('change', () => {
      if (!isOn() || isOwnChange) return;
      options[1 - index].checked = true;
      pager.slideTo(index);
    });
  }
}
