const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f]/;

export function safeNext(raw: string | null | undefined, appUrl: string): string {
  const fallback = '/studio';
  if (typeof raw !== 'string') return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;
  if (raw.includes('\\') || raw.includes('//')) return fallback;
  if (CONTROL_CHARACTER_PATTERN.test(raw)) return fallback;
  try {
    const resolved = new URL(raw, appUrl);
    const base = new URL(appUrl);
    if (resolved.origin !== base.origin) return fallback;
    return raw;
  } catch {
    return fallback;
  }
}
