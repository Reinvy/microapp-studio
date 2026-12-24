export function isHexColor(value: string | undefined): value is string {
  return Boolean(value && /^#[0-9a-fA-F]{6}$/.test(value));
}

export function expandHexColor(value: string): string {
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const h = value.slice(1);
    return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
  }
  return value.toUpperCase();
}

export function relativeLuminance(hex: string): number {
  const normalized = expandHexColor(hex).slice(1);
  const channels = [0, 2, 4].map((start) => parseInt(normalized.slice(start, start + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

export function contrastRatio(foreground: string, background: string): number {
  if (!isHexColor(foreground) || !isHexColor(background)) return 0;
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isDarkSurface(hexBackground: string): boolean {
  return isHexColor(hexBackground) && relativeLuminance(hexBackground) < 0.18;
}

export function readableTextOn(hexBackground: string): '#FFFFFF' | '#18181B' {
  const whiteRatio = contrastRatio('#FFFFFF', hexBackground);
  const darkRatio = contrastRatio('#18181B', hexBackground);
  return whiteRatio >= darkRatio ? '#FFFFFF' : '#18181B';
}

export function mixHexColors(colorA: string, colorB: string, weightA: number): string {
  const a = expandHexColor(colorA).slice(1);
  const b = expandHexColor(colorB).slice(1);
  const channels = [0, 2, 4].map((start) => {
    const va = parseInt(a.slice(start, start + 2), 16);
    const vb = parseInt(b.slice(start, start + 2), 16);
    return Math.round(va * weightA + vb * (1 - weightA));
  });
  return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
