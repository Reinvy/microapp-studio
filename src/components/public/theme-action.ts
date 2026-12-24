export const PUBLIC_THEME_COOKIE = 'public-theme';
export type PublicTheme = 'light' | 'dark';

export function parsePublicThemeCookie(value: string | undefined): PublicTheme {
  return value === 'dark' ? 'dark' : 'light';
}
