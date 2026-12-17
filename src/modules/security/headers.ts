import { randomBytes } from 'node:crypto';

export const CSP_HEADER_NAME = 'Content-Security-Policy';

export const HSTS_VALUE = 'max-age=63072000; includeSubDomains; preload';

export function createNonce(): string {
  return randomBytes(16).toString('base64');
}

export function buildCsp(nonce: string): string {
  if (!nonce || /[;\s'"]/.test(nonce)) {
    throw new Error('Invalid CSP nonce');
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

export function securityHeaders(production: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'X-Frame-Options': 'DENY',
  };
  if (production) headers['Strict-Transport-Security'] = HSTS_VALUE;
  return headers;
}
