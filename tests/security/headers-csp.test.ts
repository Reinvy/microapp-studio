import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import nextConfig from '../../next.config';
import { proxy } from '@/proxy';
import {
  CSP_HEADER_NAME,
  HSTS_VALUE,
  buildCsp,
  createNonce,
  securityHeaders,
} from '@/modules/security/headers';

function listFiles(directory: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) result.push(...listFiles(path));
    else result.push(path);
  }
  return result;
}

describe('security headers and CSP', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('builds the CSP with nonce-only script-src and HTTPS image support without unsafe-eval', () => {
    const nonce = createNonce();
    expect(nonce).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    const csp = buildCsp(nonce);
    expect(csp).toBe(
      `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; frame-src 'none'; worker-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'`,
    );
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("img-src 'self' data: https:");
    const scriptDirective = csp.split(';').map((part) => part.trim()).find((part) => part.startsWith('script-src'));
    expect(scriptDirective).toContain(`'nonce-${nonce}'`);
    expect(scriptDirective).not.toContain("'unsafe-inline'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(() => buildCsp('')).toThrow();
    expect(() => buildCsp("bad'nonce")).toThrow();
  });

  it('allows unsafe-eval in script-src only when development mode is explicitly enabled', () => {
    const nonce = createNonce();
    const devCsp = buildCsp(nonce, { development: true });
    const scriptDirective = devCsp
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('script-src'));
    expect(scriptDirective).toBe(`script-src 'self' 'nonce-${nonce}' 'unsafe-eval'`);
    expect(buildCsp(nonce, { development: false })).not.toContain('unsafe-eval');
    expect(buildCsp(nonce)).not.toContain('unsafe-eval');
  });

  it('produces unique nonces and applies nonce CSP plus security headers in proxy', () => {
    const seenNonces = new Set<string>();
    const seenRequestIds = new Set<string>();
    for (const path of ['/', '/templates', '/login', '/studio', '/studio/new', '/settings', '/privacy', '/terms', '/a/demo']) {
      const request = new NextRequest(`http://localhost:3000${path}`);
      const response = proxy(request);
      const csp = response.headers.get(CSP_HEADER_NAME);
      expect(csp, path).toBeTruthy();
      const nonce = /'nonce-([^']+)'/.exec(csp ?? '')?.[1];
      expect(nonce, path).toBeTruthy();
      if (!nonce) continue;
      expect(seenNonces.has(nonce)).toBe(false);
      seenNonces.add(nonce);
      expect(csp).not.toContain('unsafe-eval');
      expect(response.headers.get('x-request-id')).toBeTruthy();
      const requestId = response.headers.get('x-request-id') ?? '';
      expect(seenRequestIds.has(requestId)).toBe(false);
      seenRequestIds.add(requestId);
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(response.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
      expect(response.headers.get('Permissions-Policy')).toBe(
        'camera=(), microphone=(), geolocation=()',
      );
      expect(response.headers.get('X-Frame-Options')).toBe('DENY');
    }
    expect(seenNonces.size).toBe(9);
  });

  it('includes HSTS only in production security headers', () => {
    expect(securityHeaders(true)).toMatchObject({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'X-Frame-Options': 'DENY',
      'Strict-Transport-Security': HSTS_VALUE,
    });
    expect(securityHeaders(false)).not.toHaveProperty('Strict-Transport-Security');
  });

  it('does not ship a service worker or forbidden dynamic HTML injection', () => {
    const publicFiles = listFiles(resolve(process.cwd(), 'public'));
    expect(publicFiles.some((file) => /(?:service-worker|sw)\.(?:js|mjs)$/i.test(file))).toBe(false);
    const sourceFiles = listFiles(resolve(process.cwd(), 'src')).filter((file) =>
      /\.(?:ts|tsx|js|jsx)$/.test(file),
    );
    for (const file of sourceFiles) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toContain('dangerouslySetInnerHTML');
      expect(source, file).not.toContain('navigator.serviceWorker');
    }
  });

  it('sets security headers through the Next config for all routes', async () => {
    const headers = await nextConfig.headers?.();
    expect(headers).toBeDefined();
    const globalRule = headers?.find((rule) => rule.source === '/:path*');
    expect(globalRule).toBeDefined();
    const keys = new Set(globalRule?.headers.map((header) => header.key) ?? []);
    const expected = new Set([
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'X-Frame-Options',
    ]);
    if (process.env.NODE_ENV === 'production') expected.add('Strict-Transport-Security');
    expect(keys).toEqual(expected);
  });
});
