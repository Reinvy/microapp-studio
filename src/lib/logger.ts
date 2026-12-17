import pino from 'pino';
import type { Logger } from 'pino';
import { getEnv } from '@/lib/env';

let cached: Logger | undefined;

export function getLogger(): Logger {
  if (!cached) {
    cached = pino({
      level: getEnv().LOG_LEVEL,
      redact: {
        paths: [
          'email',
          'token',
          'password',
          'secret',
          'cookie',
          'authorization',
          'headers.cookie',
          'headers.authorization',
          'req.headers.cookie',
          'req.headers.authorization',
          'user.email',
          'user.token',
          '*.email',
          '*.token',
          '*.cookie',
          '*.authorization',
        ],
        censor: '[redacted]',
      },
    });
  }
  return cached;
}
