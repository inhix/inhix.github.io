/**
 * Every theme the switcher offers. To add one: add it here, create
 * src/styles/themes/<id>.css scoped to [data-theme='<id>'], and import that
 * file in src/layouts/Base.astro. If it shows panels as windows, also add it
 * to the selector in src/styles/themes/windows.css.
 */
export const themes = [
  { id: 'modern', label: 'Modern' },
  { id: 'win95', label: 'Windows 95' },
  { id: 'xp', label: 'Windows XP' },
  { id: 'osx', label: 'Mac OS X' },
] as const;

export type ThemeId = (typeof themes)[number]['id'];

export const defaultTheme: ThemeId = 'modern';
export const themeStorageKey = 'theme';
