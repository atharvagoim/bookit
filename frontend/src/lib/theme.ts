export type Theme = 'light' | 'dark';

const KEY = 'bookit.theme';

export const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

/** Puts back the theme chosen last time; light until one has been chosen. */
export function initTheme() {
  try {
    if (localStorage.getItem(KEY) === 'dark') document.documentElement.dataset.theme = 'dark';
  } catch {
    // Without storage there is nothing to put back.
  }
}
