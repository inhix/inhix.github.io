// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://inhix.github.io',
  // In the corner, where it covers the least of each theme.
  devToolbar: { enabled: true, placement: 'bottom-right' },
});
