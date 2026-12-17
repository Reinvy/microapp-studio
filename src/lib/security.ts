import { createHmac } from 'node:crypto';

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TOKEN_PATTERN = /\btoken=[^&\s]+/gi;

export function sanitizeText(value: string): string {
  return value.replace(EMAIL_PATTERN, '[redacted-email]').replace(TOKEN_PATTERN, 'token=[redacted]');
}

export interface SanitizedError {
  name: string;
  message: string;
  stack?: string;
}

export function sanitizeError(error: unknown): SanitizedError {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: sanitizeText(error.message),
      ...(error.stack ? { stack: sanitizeText(error.stack) } : {}),
    };
  }
  return { name: 'UnknownError', message: sanitizeText(String(error)) };
}

export function rateLimitHmac(secret: string, scope: string, identifier: string): string {
  return createHmac('sha256', secret).update(`${scope}\0${identifier}`).digest('hex');
}
