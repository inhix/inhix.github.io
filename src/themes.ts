/**
 * Every theme the switcher offers. To add one: add it here, create
 * src/styles/themes/<id>.css scoped to [data-theme='<id>'], and import that
 * file in src/layouts/Base.astro.
 */
export const themes = [
  { id: 'modern', label: 'Modern' },
  { id: 'xp', label: 'XP' },
] as const;

export type ThemeId = (typeof themes)[number]['id'];

export const defaultTheme: ThemeId = 'modern';
export const themeStorageKey = 'theme';
