import type { ThemeOverrides } from '@/modules/apps/document';

export interface PaletteHex {
  fg: string;
  muted: string;
  primary: string;
  onPrimary: string;
  bg: string;
  surface: string;
  raised: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  accent: string;
  border: string;
  borderStrong: string;
}

export const THEME_PALETTE_HEX: Record<'light' | 'paper' | 'moss' | 'lacquer', PaletteHex> = {
  light: {
    fg: '#1B1714',
    muted: '#5F554B',
    primary: '#B4330F',
    onPrimary: '#FFFFFF',
    bg: '#FFF7E8',
    surface: '#FFFFFF',
    raised: '#FFFFFF',
    success: '#16704A',
    warning: '#8A5300',
    error: '#B3261E',
    info: '#1E4FA3',
    accent: '#F2B233',
    border: '#E7D7BC',
    borderStrong: '#8B7A64',
  },
  paper: {
    fg: '#1b1613',
    muted: '#6a5f55',
    primary: '#6b1e29',
    onPrimary: '#fff9f0',
    bg: '#ece7dd',
    surface: '#f8f4ec',
    raised: '#fffdf8',
    success: '#246046',
    warning: '#7a4b00',
    error: '#a1262f',
    info: '#2f5568',
    accent: '#6b1e29',
    border: '#d6ccbe',
    borderStrong: '#8f8071',
  },
  moss: {
    fg: '#f2ebdd',
    muted: '#b6beaf',
    primary: '#d8b56c',
    onPrimary: '#1a140c',
    bg: '#122019',
    surface: '#1a2b22',
    raised: '#22372b',
    success: '#8cd0ae',
    warning: '#e5b86b',
    error: '#f09ca1',
    info: '#93c7d8',
    accent: '#d8b56c',
    border: '#33483b',
    borderStrong: '#728879',
  },
  lacquer: {
    fg: '#f3ebdf',
    muted: '#b8a999',
    primary: '#d0a86c',
    onPrimary: '#1c130d',
    bg: '#16110f',
    surface: '#201815',
    raised: '#2a1f1b',
    success: '#86d3ac',
    warning: '#e8b668',
    error: '#f1959b',
    info: '#93c9df',
    accent: '#d0a86c',
    border: '#3e302b',
    borderStrong: '#786257',
  },
};

export function resolveColorToHex(
  value: string | undefined,
  theme: 'light' | 'paper' | 'moss' | 'lacquer',
  overrides?: ThemeOverrides,
): string {
  const palette = { ...THEME_PALETTE_HEX[theme] };
  if (overrides) {
    if (overrides.primary) {
      palette.primary = overrides.primary;
      palette.accent = overrides.accent ?? overrides.primary;
    }
    if (overrides.onPrimary) palette.onPrimary = overrides.onPrimary;
    if (overrides.bg) palette.bg = overrides.bg;
    if (overrides.surface) palette.surface = overrides.surface;
    if (overrides.text) palette.fg = overrides.text;
    if (overrides.muted) palette.muted = overrides.muted;
    if (overrides.accent) palette.accent = overrides.accent;
  }
  if (!value) return palette.fg;
  if (value.startsWith('#')) return value;
  return palette[value as keyof PaletteHex] ?? palette.fg;
}
