export const STUDIO_THEMES = ['system', 'paper', 'lacquer'] as const;
export type StudioTheme = (typeof STUDIO_THEMES)[number];

export const APP_THEMES = ['lacquer', 'paper', 'moss'] as const;
export type AppTheme = (typeof APP_THEMES)[number];

export const STUDIO_THEME_COOKIE = 'studio-theme';

export function parseStudioTheme(value: string | undefined | null): StudioTheme | null {
  if (value && (STUDIO_THEMES as readonly string[]).includes(value)) {
    return value as StudioTheme;
  }
  return null;
}

export function parseAppTheme(value: string | undefined | null): AppTheme | null {
  if (value && (APP_THEMES as readonly string[]).includes(value)) {
    return value as AppTheme;
  }
  return null;
}
