import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/health/route';
import { onRequestError } from '@/instrumentation';
import { logRequest } from '@/lib/logger';
import { resetDatabase } from '../helpers/reset-db';

interface CaptureResult {
  stdout: string;
  lines: Record<string, unknown>[];
}

async function captureStdout<T>(fn: () => T | Promise<T>): Promise<CaptureResult & { result: T }> {
  const chunks: string[] = [];
  const spy = vi.spyOn(process.stdout, 'write').mockImplementation(((chunk: string | Uint8Array) => {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write);
  try {
    const result = await fn();
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    const stdout = chunks.join('');
    const lines = stdout
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    return { stdout, lines, result };
  } finally {
    spy.mockRestore();
  }
}

beforeEach(async () => {
  vi.restoreAllMocks();
  await resetDatabase();
});

describe('health endpoint and structured request logging', () => {
  it('returns 200 with no-store and logs requestId, route, status, duration, and level', async () => {
    const start = Date.now() - 25;
    const request = new Request('http://localhost:3000/api/health', {
      method: 'GET',
      headers: { 'x-request-id': 'req-health-1', 'x-request-start': String(start) },
    });
    const { result, lines, stdout } = await captureStdout(() => GET(request));
    expect(result.status).toBe(200);
    expect(result.headers.get('cache-control')).toBe('no-store');
    expect(result.headers.get('x-request-id')).toBe('req-health-1');
    expect(await result.json()).toEqual({ status: 'ok', database: 'ok' });
    const line = lines.find((item) => item.requestId === 'req-health-1');
    expect(line).toBeDefined();
    expect(line).toMatchObject({
      route: '/api/health',
      method: 'GET',
      status: 200,
      level: 30,
    });
    expect(line?.durationMs).toBeTypeOf('number');
    expect(Number(line?.durationMs)).toBeGreaterThanOrEqual(20);
    expect(line?.msg).toBe('health-check');
    expect(stdout).not.toContain('postgresql://');
  });

  it('logs sanitized request errors through instrumentation without PII', async () => {
    const { lines, stdout } = await captureStdout(() =>
      onRequestError(
        new Error('render failed for user@example.test token=raw-token Bearer raw-bearer'),
        {
          path: '/templates?email=user@example.test',
          method: 'GET',
          headers: {
            'x-request-id': 'req-error-1',
            'x-request-start': String(Date.now() - 10),
          },
        },
        {
          routerKind: 'App Router',
          routePath: '/templates',
          routeType: 'render',
          revalidateReason: undefined,
        },
      ),
    );
    const line = lines.find((item) => item.requestId === 'req-error-1');
    expect(line).toBeDefined();
    expect(line).toMatchObject({
      route: '/templates',
      method: 'GET',
      status: 500,
      level: 50,
      msg: 'request-error',
    });
    expect(line?.durationMs).toBeTypeOf('number');
    expect(stdout).not.toContain('user@example.test');
    expect(stdout).not.toContain('raw-token');
    expect(stdout).not.toContain('raw-bearer');
    expect(JSON.stringify(line?.err)).toContain('[redacted-email]');
    expect(JSON.stringify(line?.err)).toContain('token=[redacted]');
  });

  it('does not throw when logging receives JSON-safe request metadata', async () => {
    const { lines } = await captureStdout(() =>
      logRequest({
        requestId: 'req-safe',
        route: '/studio',
        method: 'GET',
        status: 404,
        durationMs: 3,
        event: 'not-found',
      }),
    );
    const line = lines.find((item) => item.requestId === 'req-safe');
    expect(line).toMatchObject({
      route: '/studio',
      status: 404,
      level: 40,
      durationMs: 3,
    });
  });
});
