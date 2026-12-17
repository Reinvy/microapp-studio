import { describe, expect, it } from 'vitest';
import { safeNext } from '@/modules/accounts/next';

const APP_URL = 'http://localhost:3000';

describe('safeNext', () => {
  it('accepts relative paths and preserves query strings', () => {
    expect(safeNext('/studio', APP_URL)).toBe('/studio');
    expect(safeNext('/studio/new?template=intake-klien', APP_URL)).toBe(
      '/studio/new?template=intake-klien',
    );
    expect(safeNext('/a/demo/page?x=1', APP_URL)).toBe('/a/demo/page?x=1');
  });

  it('falls back to /studio for unsafe or invalid values', () => {
    const unsafe = [
      null,
      undefined,
      '',
      'studio',
      '//evil.example',
      '///evil.example',
      'https://evil.example',
      'http://evil.example',
      '\\\\evil',
      '/\\evil',
      '/studio\\path',
      '/next?url=https://evil.example',
      '/next?x=//evil',
      '/studio\nnext',
      '/studio\u0000x',
      'javascript:alert(1)',
    ];
    for (const value of unsafe) {
      expect(safeNext(value, APP_URL), String(value)).toBe('/studio');
    }
  });

  it('rejects values resolving to another origin', () => {
    expect(safeNext('/studio', 'http://localhost:3000')).toBe('/studio');
    expect(safeNext('/studio', 'https://localhost:3000')).toBe('/studio');
    expect(safeNext('/studio', 'not-a-url')).toBe('/studio');
  });
});
