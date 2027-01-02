import { photoGestures } from './gestures';
import { keepInView, setZoomed } from './windows';

/** Opens a photo in the viewer, and moves through the photos on the page. */
const viewer = document.querySelector<HTMLDialogElement>('[data-viewer]');
const photos = [...document.querySelectorAll<HTMLButtonElement>('[data-photo]')];

if (viewer && photos.length) {
  const title = viewer.querySelector<HTMLElement>('.panel__title')!;
  const stage = viewer.querySelector<HTMLElement>('.viewer__stage')!;
  const description = viewer.querySelector<HTMLElement>('.viewer__description')!;
  const count = viewer.querySelector<HTMLElement>('.viewer__count')!;
  let current = 0;
  let openedAt = 0;

  const wrap = (index: number) => (index + photos.length) % photos.length;

  function pictureOf(index: number) {
    const picture = photos[index].firstElementChild!.cloneNode(true) as SVGSVGElement;
    const { width, height } = picture.viewBox.baseVal;
    picture.style.setProperty('--ratio', String(width / height));
    return picture;
  }

  /** Swaps a photo's small version for the large one, once that has arrived. */
  function sharpen(picture: Element | null | undefined) {
    const image = picture?.querySelector('image[data-full]');
    if (!image) return;
    const full = image.getAttribute('data-full')!;
    image.removeAttribute('data-full');
    const loader = new Image();
    loader.src = full;
    loader.decode().then(() => image.setAttribute('href', full), () => image.setAttribute('data-full', full));
  }

  const gestures = photoGestures(stage, {
    step: (offset) => show(current + offset),
    scrolledTo: (index) => {
      if (index !== current) select(index);
    },
    // Themes can hide their bars with this. The second click of a double-click
    // on a photo in the grid lands here too, and doesn't count.
    tap: () => {
      if (performance.now() - openedAt > 700) viewer.toggleAttribute('data-bare');
    },
  });

  /** Makes a photo the current one: its texts, and its place in the strip. */
  function select(index: number) {
    current = index;
    const { photo, description: text } = photos[index].dataset;
    title.textContent = photo!;
    description.textContent = text ?? '';
    count.textContent = `${index + 1} of ${photos.length}`;
    stage.querySelectorAll('.viewer__frame').forEach((frame, place) => {
      frame.toggleAttribute('data-current', place === index);
      frame.ariaHidden = String(place !== index);
      if (Math.abs(place - index) <= 1) sharpen(frame);
    });
    if (!stage.querySelector('.viewer__frame')) sharpen(stage);
  }

  function show(index: number) {
    gestures.reset(); // The photo that leaves may be enlarged.
    const next = wrap(index);
    if (!gestures.slides()) {
      const picture = pictureOf(next);
      // For what a theme draws over the photo
      stage.style.setProperty('--ratio', picture.style.getPropertyValue('--ratio'));
      stage.replaceChildren(picture);
    } else if (!stage.querySelector('.viewer__frame')) {
      stage.replaceChildren(
        ...photos.map((_, place) => {
          const frame = document.createElement('div');
          frame.className = 'viewer__frame';
          frame.append(pictureOf(place));
          return frame;
        }),
      );
    }
    select(next);
    gestures.reset();
  }

  /** For the theme that shows the viewer inside the page area. */
  function measurePage() {
    const page = document.querySelector<HTMLElement>('.page')!;
    const { left, top } = page.getBoundingClientRect();
    viewer!.style.setProperty('--page-left', `${left + page.clientLeft}px`);
    viewer!.style.setProperty('--page-top', `${top + page.clientTop}px`);
    viewer!.style.setProperty('--page-width', `${page.clientWidth}px`);
    viewer!.style.setProperty('--page-height', `${page.clientHeight}px`);
  }

  photos.forEach((photo, index) =>
    photo.addEventListener('click', () => {
      measurePage();
      viewer.removeAttribute('data-bare');
      openedAt = performance.now();
      viewer.showModal();
      show(index);
      setZoomed(viewer, false); // Starts small, with the folder showing behind.
      keepInView(viewer); // It may have been dragged before the window changed.
    }),
  );
  addEventListener('resize', measurePage);

  for (const button of viewer.querySelectorAll<HTMLButtonElement>('[data-viewer-step]')) {
    button.addEventListener('click', () => show(current + Number(button.dataset.viewerStep)));
  }
  for (const button of viewer.querySelectorAll('[data-viewer-close]')) {
    button.addEventListener('click', () => viewer.close());
  }

  viewer.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1);
    else if (event.key === 'ArrowRight') show(current + 1);
    else {
      // Brings hidden buttons back for the keyboard.
      if (event.key === 'Tab') viewer.removeAttribute('data-bare');
      return;
    }
    event.preventDefault();
  });

  const isOutside = ({ clientX, clientY }: MouseEvent) => {
    const { left, right, top, bottom } = viewer.getBoundingClientRect();
    return clientX < left || clientX > right || clientY < top || clientY > bottom;
  };

  // A click on the page around it closes the viewer, but not a drag that ends there.
  let pressedOutside = false;
  viewer.addEventListener('pointerdown', (event) => {
    pressedOutside = event.target === viewer && isOutside(event);
  });
  viewer.addEventListener('click', (event) => {
    // The second click of a double-click on a photo lands here too.
    if (event.target === viewer && pressedOutside && isOutside(event) && event.detail < 2) viewer.close();
  });
}
