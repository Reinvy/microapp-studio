import { randomBytes } from 'node:crypto';

export const CSP_HEADER_NAME = 'Content-Security-Policy';

export const HSTS_VALUE = 'max-age=63072000; includeSubDomains; preload';

export function createNonce(): string {
  return randomBytes(16).toString('base64');
}

export function buildCsp(nonce: string, options: { development?: boolean } = {}): string {
  if (!nonce || /[;\s'"]/.test(nonce)) {
    throw new Error('Invalid CSP nonce');
  }
  // React/Turbopack dev mode requires dynamic code evaluation for debugging
  // features such as reconstructing call stacks. Production keeps a strict
  // nonce-only script-src without 'unsafe-eval'.
  const scriptSrc = options.development
    ? `script-src 'self' 'nonce-${nonce}' 'unsafe-eval'`
    : `script-src 'self' 'nonce-${nonce}'`;
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'none'",
    "worker-src 'none'",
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
