export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 48;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const RESERVED_SLUGS = [
  'api',
  'app',
  'a',
  'www',
  'admin',
  'studio',
  'templates',
  'login',
  'settings',
  'privacy',
  'terms',
  'health',
  'new',
  'assets',
  'favicon.ico',
] as const;

const reservedSlugSet = new Set<string>(RESERVED_SLUGS);

export function truncateSlug(value: string): string {
  return value.slice(0, SLUG_MAX_LENGTH).replace(/-+$/g, '');
}

export function slugify(input: string): string {
  const normalized = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (normalized.length === 0) return 'app';
  const truncated = truncateSlug(normalized);
  if (truncated.length < SLUG_MIN_LENGTH) return 'app';
  return truncated;
}

export function validateSlug(value: string): { ok: true } | { ok: false; reason: 'format' | 'reserved' } {
  if (typeof value !== 'string') return { ok: false, reason: 'format' };
  if (reservedSlugSet.has(value)) return { ok: false, reason: 'reserved' };
  if (
    value.length < SLUG_MIN_LENGTH ||
    value.length > SLUG_MAX_LENGTH ||
    !SLUG_PATTERN.test(value)
  ) {
    return { ok: false, reason: 'format' };
  }
  return { ok: true };
}

export function isValidSlug(value: string): boolean {
  return validateSlug(value).ok;
}

export function withSlugSuffix(base: string, suffix: number): string {
  const suffixText = `-${suffix}`;
  const trimmedBase = base
    .slice(0, SLUG_MAX_LENGTH - suffixText.length)
    .replace(/-+$/g, '');
  return `${trimmedBase || 'app'}${suffixText}`;
}

export function uniqueSlugCandidate(baseName: string, taken: ReadonlySet<string>): string {
  let base = slugify(baseName);
  if (reservedSlugSet.has(base)) base = withSlugSuffix(base, 2);
  if (isValidSlug(base) && !taken.has(base)) return base;
  for (let suffix = 2; suffix < 10_000; suffix += 1) {
    const candidate = withSlugSuffix(base, suffix);
    if (isValidSlug(candidate) && !taken.has(candidate)) return candidate;
  }
  return withSlugSuffix('app', 10_000);
}
