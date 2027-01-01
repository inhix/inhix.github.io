/**
 * Every theme the switcher offers. To add one: add it here, create
 * src/styles/themes/<id>.css scoped to [data-theme='<id>'], and import that
 * file in src/layouts/Base.astro. If it shows panels as windows, also add it
 * to the selector in src/styles/themes/windows.css.
 */
export const themes = [
  { id: 'modern', label: 'Modern' },
  { id: 'ios6', label: 'iOS 6' },
  { id: 'win95', label: 'Windows 95' },
  { id: 'xp', label: 'Windows XP' },
  { id: 'win7', label: 'Windows 7' },
  { id: 'os9', label: 'Mac OS 9' },
  { id: 'osx', label: 'Mac OS X' },
  { id: 'nokia', label: 'Nokia 3310' },
  { id: 'winamp', label: 'Winamp' },
  { id: 'web99', label: 'Web 1.0' },
] as const;

export type ThemeId = (typeof themes)[number]['id'];

export const defaultTheme: ThemeId = 'modern';
export const themeStorageKey = 'theme';
/** Set while iOS 6, picked on another page, goes to its home screen. */
export const unlockKey = 'unlock';
