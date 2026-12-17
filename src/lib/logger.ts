import pino from 'pino';
import type { Logger, LogFn } from 'pino';
import { getEnv } from '@/lib/env';
import { rateLimitHmac, sanitizeError, sanitizeText } from '@/lib/security';

let cached: Logger | undefined;

type HeaderSource =
  | Headers
  | Readonly<Record<string, string | string[] | undefined>>;

const SENSITIVE_EXACT_KEYS = new Set([
  'data',
  'fields',
  'values',
  'formdata',
  'body',
  'content',
  'ip',
  'ipaddress',
  'remoteaddress',
  'useragent',
  'xforwardedfor',
  'xrealip',
  'userid',
]);

function normalizedKey(key: string): string {
  return key.replace(/[-_]/g, '').toLowerCase();
}

function isSensitiveKey(key: string): boolean {
  const normalized = normalizedKey(key);
  if (SENSITIVE_EXACT_KEYS.has(normalized)) return true;
  return (
    normalized.includes('email') ||
    normalized.includes('token') ||
    normalized.includes('password') ||
    normalized.includes('secret') ||
    normalized.includes('cookie') ||
    normalized.includes('authorization') ||
    normalized.includes('apikey') ||
    normalized.includes('payload')
  );
}

function redactLogValue(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (depth > 8) return '[truncated]';
  if (typeof value === 'string') return sanitizeText(value);
  if (typeof value !== 'object' || value === null) return value;
  if (value instanceof Date) return value;
  if (value instanceof Error) return sanitizeError(value);
  if (seen.has(value)) return '[circular]';
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => redactLogValue(item, seen, depth + 1));
    }
    const output: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      output[key] = isSensitiveKey(key)
        ? '[redacted]'
        : redactLogValue(child, seen, depth + 1);
    }
    return output;
  } finally {
    seen.delete(value);
  }
}

function redactLogArgument(argument: unknown): unknown {
  return redactLogValue(argument, new WeakSet(), 0);
}

export function getLogger(): Logger {
  if (!cached) {
    cached = pino(
      {
        level: getEnv().LOG_LEVEL,
        redact: {
          paths: [
            'email',
            'token',
            'password',
            'secret',
            'cookie',
            'authorization',
            'set-cookie',
            'headers.cookie',
            'headers.authorization',
            'headers.set-cookie',
            'req.headers.cookie',
            'req.headers.authorization',
            'user.email',
            'user.token',
            '*.email',
            '*.token',
            '*.password',
            '*.secret',
            '*.cookie',
            '*.authorization',
            '*.data',
          ],
          censor: '[redacted]',
        },
        serializers: {
          err: sanitizeError,
          error: sanitizeError,
        },
        hooks: {
          logMethod(this: Logger, args: Parameters<LogFn>, method: LogFn) {
            const sanitized = args.map((argument) => redactLogArgument(argument)) as Parameters<LogFn>;
            method.apply(this, sanitized);
          },
        },
      },
      process.stdout,
    );
  }
  return cached;
}

function headerValue(source: HeaderSource, name: string): string | null {
  if (source instanceof Headers) return source.get(name);
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(source)) {
    if (key.toLowerCase() !== wanted) continue;
    if (Array.isArray(value)) return value[0] ?? null;
    return value ?? null;
  }
  return null;
}

export interface RequestLogMeta {
  requestId: string;
  durationMs: number;
}

function normalizeRequestId(raw: string | null | undefined): string {
  if (!raw) return 'unknown';
  const candidate = raw.trim();
  if (/^[A-Za-z0-9._:-]{1,128}$/.test(candidate)) return candidate;
  return 'unknown';
}

export function requestMetaFromHeaders(
  headers?: HeaderSource | null,
  now: number = Date.now(),
): RequestLogMeta {
  if (!headers) return { requestId: 'unknown', durationMs: 0 };
  const requestId = normalizeRequestId(headerValue(headers, 'x-request-id'));
  const rawStart = headerValue(headers, 'x-request-start');
  const parsedStart = rawStart === null ? Number.NaN : Number(rawStart);
  const startedAt = Number.isFinite(parsedStart) && parsedStart > 0 ? parsedStart : now;
  return { requestId, durationMs: Math.max(0, now - startedAt) };
}

function cleanRoute(route: string): string {
  const pathOnly = route.split(/[?#]/, 1)[0] ?? '/';
  const normalized = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  return sanitizeText(normalized.slice(0, 200));
}

export interface RequestLogFields {
  requestId?: string | null;
  route: string;
  method?: string | null;
  status: number;
  durationMs: number;
  userId?: string | null;
  err?: unknown;
  event?: string;
}

export function logRequest(fields: RequestLogFields): void {
  try {
    const env = getEnv();
    const userIdHash = fields.userId
      ? rateLimitHmac(env.BETTER_AUTH_SECRET, 'log-user-id', fields.userId).slice(0, 32)
      : undefined;
    const record: Record<string, unknown> = {
      requestId: normalizeRequestId(fields.requestId),
      route: cleanRoute(fields.route),
      method: fields.method ?? undefined,
      status: fields.status,
      durationMs: Math.max(0, Math.round(fields.durationMs)),
    };
    if (userIdHash) record.userIdHash = userIdHash;
    const message = fields.event ?? 'request';
    const logger = getLogger();
    if (fields.err !== undefined) {
      const payload = { ...record, err: fields.err };
      if (fields.status >= 500) logger.error(payload, message);
      else logger.warn(payload, message);
    } else if (fields.status >= 500) {
      logger.error(record, message);
    } else if (fields.status >= 400) {
      logger.warn(record, message);
    } else {
      logger.info(record, message);
    }
  } catch {
    // Logging must never break request handling.
  }
}
