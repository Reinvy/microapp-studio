import { describe, expect, it } from 'vitest';
import {
  RESERVED_SLUGS,
  SLUG_MAX_LENGTH,
  isValidSlug,
  slugify,
  uniqueSlugCandidate,
  validateSlug,
  withSlugSuffix,
} from '@/modules/apps/slug';

describe('slug rules', () => {
  it('normalizes NFKD, lowercases, and collapses non-alphanumeric runs into single hyphens', () => {
    expect(slugify('Café Déjà Vu')).toBe('cafe-deja-vu');
    expect(slugify('  Toko   Baru!!  ')).toBe('toko-baru');
    expect(slugify('ÉLAN / 2026')).toBe('elan-2026');
    expect(slugify('---')).toBe('app');
    expect(slugify('a')).toBe('app');
  });

  it('truncates to 48 characters without a trailing hyphen', () => {
    const long = slugify('a'.repeat(47) + ' b');
    expect(long.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
    expect(long.endsWith('-')).toBe(false);
    expect(long).toBe('a'.repeat(47));
  });

  it('accepts only 3-48 characters with single interior hyphens', () => {
    expect(isValidSlug('abc')).toBe(true);
    expect(isValidSlug('a-b-c')).toBe(true);
    expect(isValidSlug('toko-2026')).toBe(true);
    expect(isValidSlug('ab')).toBe(false);
    expect(isValidSlug('a'.repeat(49))).toBe(false);
    expect(isValidSlug('-abc')).toBe(false);
    expect(isValidSlug('abc-')).toBe(false);
    expect(isValidSlug('a--b')).toBe(false);
    expect(isValidSlug('Abc')).toBe(false);
    expect(isValidSlug('a_b')).toBe(false);
    expect(isValidSlug('a b')).toBe(false);
    expect(isValidSlug('café')).toBe(false);
  });

  it('rejects every reserved slug', () => {
    for (const slug of RESERVED_SLUGS) {
      expect(validateSlug(slug)).toEqual({ ok: false, reason: 'reserved' });
      expect(isValidSlug(slug)).toBe(false);
    }
    expect(validateSlug('intake-klien')).toEqual({ ok: true });
    expect(validateSlug('Bad Slug')).toEqual({ ok: false, reason: 'format' });
  });

  it('builds unique candidates with suffix on collision and reserved fallback', () => {
    expect(uniqueSlugCandidate('Intake Klien', new Set())).toBe('intake-klien');
    expect(uniqueSlugCandidate('Intake Klien', new Set(['intake-klien']))).toBe('intake-klien-2');
    expect(
      uniqueSlugCandidate('Intake Klien', new Set(['intake-klien', 'intake-klien-2'])),
    ).toBe('intake-klien-3');
    expect(uniqueSlugCandidate('Studio', new Set())).toBe('studio-2');
    expect(withSlugSuffix('a'.repeat(48), 2)).toHaveLength(48);
    expect(withSlugSuffix('a'.repeat(48), 2).endsWith('-2')).toBe(true);
  });
});
