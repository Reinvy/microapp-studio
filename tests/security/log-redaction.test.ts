import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getLogger, logRequest } from '@/lib/logger';
import { rateLimitHmac, sanitizeError, sanitizeText } from '@/lib/security';
import { getEnv } from '@/lib/env';

interface CaptureResult {
  stdout: string;
  lines: Record<string, unknown>[];
}

async function captureStdout(fn: () => void | Promise<void>): Promise<CaptureResult> {
  const chunks: string[] = [];
  const spy = vi.spyOn(process.stdout, 'write').mockImplementation(((chunk: string | Uint8Array) => {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write);
  try {
    await fn();
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    spy.mockRestore();
  }
  const stdout = chunks.join('');
  const lines = stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Record<string, unknown>);
  return { stdout, lines };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('log redaction and request logging', () => {
  it('redacts sensitive keys, nested headers, form data, and message PII', async () => {
    const logger = getLogger();
    const { stdout, lines } = await captureStdout(() => {
      logger.info(
        {
          email: 'alice@example.com',
          token: 'token-abc-123',
          password: 'super-password',
          cookie: 'session=raw-cookie',
          authorization: 'Bearer raw-token',
          headers: {
            cookie: 'session=header-cookie',
            authorization: 'Bearer header-token',
            'x-request-id': 'keep-request-id',
          },
          data: { email: 'form@example.com', answer: 'isi rahasia formulir' },
          nested: { userEmail: 'nested@example.com' },
          message: 'contact bob@example.com token=secret-token-value',
          requestId: 'req-log-1',
          status: 500,
        },
        'request',
      );
    });
    expect(lines.length).toBeGreaterThan(0);
    const line = lines.find((item) => item.requestId === 'req-log-1');
    expect(line).toBeDefined();
    expect(stdout).not.toContain('alice@example.com');
    expect(stdout).not.toContain('token-abc-123');
    expect(stdout).not.toContain('super-password');
    expect(stdout).not.toContain('raw-cookie');
    expect(stdout).not.toContain('header-cookie');
    expect(stdout).not.toContain('raw-token');
    expect(stdout).not.toContain('header-token');
    expect(stdout).not.toContain('form@example.com');
    expect(stdout).not.toContain('isi rahasia formulir');
    expect(stdout).not.toContain('nested@example.com');
    expect(stdout).not.toContain('bob@example.com');
    expect(stdout).not.toContain('secret-token-value');
    expect(line?.email).toBe('[redacted]');
    expect(line?.token).toBe('[redacted]');
    expect(line?.headers).toMatchObject({
      cookie: '[redacted]',
      authorization: '[redacted]',
      'x-request-id': 'keep-request-id',
    });
    expect(line?.data).toBe('[redacted]');
  });

  it('logs structured request fields, hashes user IDs, and sanitizes errors', async () => {
    const secret = getEnv().BETTER_AUTH_SECRET;
    const message = 'Email owner@example.com Bearer abc.def token=secret123 failed';
    const { lines, stdout } = await captureStdout(() => {
      logRequest({
        requestId: 'req-abcdef',
        route: '/a/demo?email=owner@example.com',
        method: 'POST',
        status: 500,
        durationMs: 12.6,
        userId: 'user-raw-id',
        event: 'public-submit',
        err: new Error(message),
      });
    });
    const line = lines.find((item) => item.requestId === 'req-abcdef');
    expect(line).toBeDefined();
    expect(line?.route).toBe('/a/demo');
    expect(line?.method).toBe('POST');
    expect(line?.status).toBe(500);
    expect(line?.durationMs).toBe(13);
    expect(line?.level).toBeTypeOf('number');
    expect(line?.userIdHash).toBe(rateLimitHmac(secret, 'log-user-id', 'user-raw-id').slice(0, 32));
    expect(stdout).not.toContain('user-raw-id');
    expect(stdout).not.toContain('owner@example.com');
    expect(stdout).not.toContain('secret123');
    expect(stdout).toContain('[redacted-email]');
    expect(JSON.stringify(line?.err)).toContain('[redacted-email]');
    expect(JSON.stringify(line?.err)).toContain('token=[redacted]');
    expect(JSON.stringify(line?.err)).toContain('Bearer [redacted]');
  });

  it('sanitizes error stacks and tokens directly', () => {
    const sanitized = sanitizeError(
      new Error('failed for user@example.com token=abc password=xyz'),
    );
    expect(sanitized.message).not.toContain('user@example.com');
    expect(sanitized.message).not.toContain('abc');
    expect(sanitized.message).not.toContain('xyz');
    expect(sanitized.message).toContain('[redacted-email]');
    expect(sanitizeText('Authorization: Bearer very-secret-token')).not.toContain(
      'very-secret-token',
    );
  });
});
