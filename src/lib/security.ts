import { createHmac } from 'node:crypto';

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TOKEN_PATTERN =
  /\b(token|access_token|refresh_token|id_token|password|secret|cookie|authorization)=([^&\s]+)/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;

export function sanitizeText(value: string): string {
  return value
    .replace(EMAIL_PATTERN, '[redacted-email]')
    .replace(TOKEN_PATTERN, (match, key: string) => `${key}=[redacted]`)
    .replace(BEARER_PATTERN, 'Bearer [redacted]');
}

export interface SanitizedError {
  name: string;
  message: string;
  stack?: string;
  digest?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function sanitizeError(error: unknown): SanitizedError {
  if (error instanceof Error) {
    const digest = isRecord(error) && typeof error.digest === 'string' ? error.digest : undefined;
    return {
      name: error.name,
      message: sanitizeText(error.message),
      ...(error.stack ? { stack: sanitizeText(error.stack) } : {}),
      ...(digest ? { digest: sanitizeText(digest) } : {}),
    };
  }
  if (isRecord(error)) {
    const name = typeof error.name === 'string' ? sanitizeText(error.name) : 'UnknownError';
    const message =
      typeof error.message === 'string' ? sanitizeText(error.message) : sanitizeText(String(error));
    const stack = typeof error.stack === 'string' ? sanitizeText(error.stack) : undefined;
    const digest = typeof error.digest === 'string' ? sanitizeText(error.digest) : undefined;
    return {
      name,
      message,
      ...(stack ? { stack } : {}),
      ...(digest ? { digest } : {}),
    };
  }
  return { name: 'UnknownError', message: sanitizeText(String(error)) };
}

export function rateLimitHmac(secret: string, scope: string, identifier: string): string {
  return createHmac('sha256', secret).update(`${scope}\0${identifier}`).digest('hex');
}
