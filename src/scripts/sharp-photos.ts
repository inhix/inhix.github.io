/** Loads the large version of the photos that a theme shows larger than their small one. */
const smallSize = 720;

const observer = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target, boundingClientRect: { width, height } } of entries) {
      if (!isIntersecting) continue;
      // Beyond 2, more pixels are hard to see and slow to load.
      const pixels = Math.max(width, height) * Math.min(devicePixelRatio, 2);
      if (pixels < smallSize * 1.15) continue;
      observer.unobserve(target);
      const image = target.querySelector('image')!;
      const loader = new Image();
      loader.src = image.dataset.full!;
      loader.decode().then(() => image.setAttribute('href', loader.src), () => {});
    }
  },
  { rootMargin: '50%' },
);

for (const photo of document.querySelectorAll('.photo-grid .photo svg')) observer.observe(photo);
