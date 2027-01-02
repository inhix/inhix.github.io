/**
 * Every theme the switcher offers, in the groups it lists them in. To add one:
 * add it here, create src/styles/themes/<id>.css scoped to
 * [data-theme='<id>'], and import that file in src/layouts/Base.astro. If it
 * shows panels as windows, also add it to the selector in
 * src/styles/themes/windows.css.
 */
export const themeGroups = [
  {
    label: 'Web',
    themes: [
      { id: 'modern', label: 'Modern' },
      { id: 'web99', label: 'Web 1.0' },
    ],
  },
  {
    label: 'Phones',
    themes: [
      { id: 'ios6', label: 'iOS 6' },
      { id: 'wp7', label: 'Windows Phone 7' },
      { id: 'sense5', label: 'HTC Sense 5' },
      { id: 'nokia', label: 'Nokia 3310' },
    ],
  },
  {
    label: 'Desktop',
    themes: [
      { id: 'win95', label: 'Windows 95' },
      { id: 'xp', label: 'Windows XP' },
      { id: 'win7', label: 'Windows 7' },
      { id: 'os9', label: 'Mac OS 9' },
      { id: 'osx', label: 'Mac OS X' },
      { id: 'winamp', label: 'Winamp' },
    ],
  },
] as const;

export type Theme = (typeof themeGroups)[number]['themes'][number];
export type ThemeId = Theme['id'];

export const themes: Theme[] = themeGroups.flatMap((group): readonly Theme[] => group.themes);

export const defaultTheme: ThemeId = 'modern';
export const themeStorageKey = 'theme';
/** Set while iOS 6, picked on another page, goes to its home screen. */
export const unlockKey = 'unlock';
