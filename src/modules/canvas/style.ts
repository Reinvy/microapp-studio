import type { CSSProperties } from 'react';
import type {
  Breakpoint,
  CanvasNode,
  ColorValue,
  HoverStyle,
  NodeFrame,
  NodeStyle,
} from '@/modules/apps/node-schema';
import type { ThemeOverrides } from '@/modules/apps/document';
import { hexColorSchema } from '@/modules/apps/node-schema';
import { isDarkSurface } from './contrast';

export const COLOR_TOKEN_VAR: Record<string, string> = {
  fg: 'var(--color-fg)',
  muted: 'var(--color-muted)',
  primary: 'var(--color-primary)',
  onPrimary: 'var(--color-on-primary)',
  bg: 'var(--color-bg)',
  surface: 'var(--color-surface)',
  raised: 'var(--color-raised)',
  success: 'var(--color-success)',
  warning: 'var(--color-warning)',
  error: 'var(--color-error)',
  info: 'var(--color-info)',
  accent: 'var(--color-accent)',
  border: 'var(--color-border)',
  borderStrong: 'var(--color-border-strong)',
};

export function resolveColor(value: ColorValue | undefined): string | undefined {
  if (!value) return undefined;
  if (value.startsWith('#')) {
    return hexColorSchema.safeParse(value).success ? value : undefined;
  }
  return COLOR_TOKEN_VAR[value];
}

export interface EffectiveNodeAppearance {
  style: NodeStyle;
  frame: NodeFrame;
  hidden: boolean;
}

export function resolveAppearanceAtBreakpoint(
  node: CanvasNode,
  breakpoint: Breakpoint,
): EffectiveNodeAppearance {
  let style: NodeStyle = { ...(node.style ?? {}) };
  let frame: NodeFrame = { ...(node.frame ?? {}) };
  let hidden = Boolean(node.hidden);

  const applyOverride = (ov: { style?: NodeStyle; frame?: NodeFrame; hidden?: boolean } | undefined): void => {
    if (!ov) return;
    if (ov.style) style = { ...style, ...ov.style };
    if (ov.frame) frame = { ...frame, ...ov.frame };
    if (ov.hidden !== undefined) hidden = ov.hidden;
  };

  if (breakpoint === 'tablet' || breakpoint === 'desktop') applyOverride(node.responsive?.tablet);
  if (breakpoint === 'desktop') applyOverride(node.responsive?.desktop);

  return { style, frame, hidden };
}

const JUSTIFY_MAP: Record<string, string> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
  around: 'space-around',
};
const ALIGN_MAP: Record<string, string> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
};
const ALIGN_SELF_MAP: Record<string, string> = {
  auto: 'auto',
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
};
const FONT_MAP: Record<string, string> = {
  sans: 'var(--font-sans)',
  display: 'var(--font-display)',
  mono: 'var(--font-mono)',
};
const SHADOW_MAP: Record<string, string> = {
  sm: 'var(--shadow-sm)',
  md: 'var(--shadow-md)',
  lg: 'var(--shadow-lg)',
  xl: 'var(--shadow-overlay)',
};

/**
 * Maps validated node style/frame tokens into a whitelisted CSSProperties object.
 * Never spreads user-provided keys or raw CSS strings.
 */
export function nodeAppearanceToCss(
  appearance: EffectiveNodeAppearance,
  hoverStyle?: HoverStyle,
): CSSProperties {
  const { style, frame } = appearance;
  const out: Record<string, string | number> = {};

  const color = resolveColor(style.color);
  const bg = resolveColor(style.backgroundColor);
  const borderColor = resolveColor(style.borderColor);
  if (color) out['--s-color'] = color;
  if (bg) out['--s-bg'] = bg;
  if (borderColor) out['--s-border-color'] = borderColor;

  const hColor = resolveColor(hoverStyle?.color);
  const hBg = resolveColor(hoverStyle?.backgroundColor);
  const hBorder = resolveColor(hoverStyle?.borderColor);
  if (hColor) out['--h-color'] = hColor;
  if (hBg) out['--h-bg'] = hBg;
  if (hBorder) out['--h-border-color'] = hBorder;
  if (hoverStyle?.opacity !== undefined) out['--h-opacity'] = hoverStyle.opacity;
  if (hoverStyle?.scale !== undefined) out['--h-scale'] = hoverStyle.scale;

  if (style.fontFamily) out.fontFamily = FONT_MAP[style.fontFamily] ?? 'var(--font-sans)';
  if (style.fontSize !== undefined) out.fontSize = `${style.fontSize}px`;
  if (style.fontWeight !== undefined) out.fontWeight = style.fontWeight;
  if (style.lineHeight !== undefined) out.lineHeight = style.lineHeight;
  if (style.letterSpacing !== undefined) out.letterSpacing = `${style.letterSpacing}em`;
  if (style.textAlign) out.textAlign = style.textAlign;
  if (style.fontStyle) out.fontStyle = style.fontStyle;
  if (style.textDecoration) out.textDecoration = style.textDecoration;
  if (style.textTransform) out.textTransform = style.textTransform;

  if (style.paddingTop !== undefined) out.paddingTop = `${style.paddingTop}px`;
  if (style.paddingRight !== undefined) out.paddingRight = `${style.paddingRight}px`;
  if (style.paddingBottom !== undefined) out.paddingBottom = `${style.paddingBottom}px`;
  if (style.paddingLeft !== undefined) out.paddingLeft = `${style.paddingLeft}px`;
  if (style.marginTop !== undefined) out.marginTop = `${style.marginTop}px`;
  if (style.marginBottom !== undefined) out.marginBottom = `${style.marginBottom}px`;
  if (style.gap !== undefined) out.gap = `${style.gap}px`;
  if (style.rowGap !== undefined) out.rowGap = `${style.rowGap}px`;
  if (style.columnGap !== undefined) out.columnGap = `${style.columnGap}px`;

  if (style.direction) out.flexDirection = style.direction;
  if (style.wrap) out.flexWrap = style.wrap;
  if (style.justify) out.justifyContent = JUSTIFY_MAP[style.justify] ?? 'flex-start';
  if (style.align) out.alignItems = ALIGN_MAP[style.align] ?? 'stretch';
  if (style.alignSelf) out.alignSelf = ALIGN_SELF_MAP[style.alignSelf] ?? 'auto';

  if (style.radius !== undefined) out.borderRadius = `${style.radius}px`;
  if (style.borderWidth !== undefined) out.borderWidth = `${style.borderWidth}px`;
  if (style.borderStyle) out.borderStyle = style.borderStyle;
  if (style.borderWidth !== undefined && style.borderWidth > 0 && !borderColor) {
    out['--s-border-color'] = 'var(--color-border)';
  }
  if (style.shadow && style.shadow !== 'none') out.boxShadow = SHADOW_MAP[style.shadow] ?? 'none';
  if (style.opacity !== undefined) out.opacity = style.opacity;
  if (style.minHeight !== undefined && style.minHeight > 0) out.minHeight = `${style.minHeight}px`;
  if (style.maxWidth !== undefined) out.maxWidth = `${style.maxWidth}px`;
  if (style.overflow) out.overflow = style.overflow;

  if (frame.positioned) {
    out.position = 'absolute';
    out.left = `${frame.x ?? 0}px`;
    out.top = `${frame.y ?? 0}px`;
    if (frame.width !== undefined) out.width = `${frame.width}px`;
    else if (frame.widthPercent !== undefined) out.width = `${frame.widthPercent}%`;
    if (frame.height !== undefined) out.height = `${frame.height}px`;
    if (frame.zIndex !== undefined) out.zIndex = frame.zIndex;
  } else {
    if (frame.widthPercent !== undefined) {
      out.width = `${frame.widthPercent}%`;
      out.flex = `0 0 ${frame.widthPercent}%`;
    }
    if (frame.height !== undefined) out.height = `${frame.height}px`;
    if (frame.alignSelf) out.alignSelf = ALIGN_SELF_MAP[frame.alignSelf] ?? 'auto';
  }

  return out as CSSProperties;
}

export function nodeGridSpanStyle(frame?: NodeFrame): CSSProperties {
  const span = frame?.span ?? 1;
  return { gridColumn: `span ${Math.max(1, Math.min(12, span))} / span ${Math.max(1, Math.min(12, span))}` };
}

export function themeOverridesToCss(
  overrides: ThemeOverrides | undefined,
  baseTheme: string,
): CSSProperties {
  if (!overrides) return {};
  const out: Record<string, string> = {};
  if (overrides.primary) {
    out['--color-primary'] = overrides.primary;
    if (!overrides.accent) out['--color-accent'] = overrides.primary;
  }
  if (overrides.onPrimary) out['--color-on-primary'] = overrides.onPrimary;
  if (overrides.bg) out['--color-bg'] = overrides.bg;
  if (overrides.surface) out['--color-surface'] = overrides.surface;
  if (overrides.text) out['--color-fg'] = overrides.text;
  if (overrides.muted) out['--color-muted'] = overrides.muted;
  if (overrides.accent) out['--color-accent'] = overrides.accent;

  if (overrides.radiusScale === 'sharp') {
    out['--app-radius'] = '2px';
    out['--radius-md'] = '2px';
    out['--radius-4'] = '2px';
  } else if (overrides.radiusScale === 'soft') {
    out['--app-radius'] = '8px';
    out['--radius-md'] = '8px';
    out['--radius-4'] = '8px';
  } else if (overrides.radiusScale === 'rounded') {
    out['--app-radius'] = '16px';
    out['--radius-md'] = '16px';
    out['--radius-4'] = '16px';
  }

  if (overrides.fontPairing === 'geist') {
    out['--app-heading-font'] = 'var(--font-sans)';
  } else if (overrides.fontPairing === 'editorial') {
    out['--app-heading-font'] = 'var(--font-display)';
  } else if (overrides.fontPairing === 'mono') {
    out['--app-heading-font'] = 'var(--font-sans)';
  }

  const effectiveBg = overrides.bg ?? (baseTheme === 'lacquer' || baseTheme === 'moss' ? '#16110F' : '#FFFFFF');
  out.colorScheme = isDarkSurface(effectiveBg) ? 'dark' : 'light';
  return out as CSSProperties;
}
