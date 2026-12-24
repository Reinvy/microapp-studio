export const STUDIO_THEMES = ['light', 'dark', 'system'] as const;
export type StudioTheme = (typeof STUDIO_THEMES)[number];
export const DEFAULT_STUDIO_THEME: StudioTheme = 'light';

export const APP_THEMES = ['light', 'paper', 'moss', 'lacquer'] as const;
export type AppTheme = (typeof APP_THEMES)[number];
export const DEFAULT_APP_THEME: AppTheme = 'light';

export const STUDIO_THEME_COOKIE = 'studio-theme';

export function parseStudioTheme(value: string | undefined | null): StudioTheme | null {
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  if (value === 'paper') return 'light';
  if (value === 'lacquer') return 'dark';
  return null;
}

export function parseAppTheme(value: string | undefined | null): AppTheme | null {
  if (value && (APP_THEMES as readonly string[]).includes(value)) {
    return value as AppTheme;
  }
  return null;
}
