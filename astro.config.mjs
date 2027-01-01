// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://inhix.github.io',
  // Photos in posts come in several sizes, for the browser to choose from.
  image: { layout: 'constrained' },
  // In the corner, where it covers the least of each theme.
  devToolbar: { enabled: true, placement: 'bottom-right' },
});
