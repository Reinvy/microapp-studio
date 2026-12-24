import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy, interpolate } from '@/lib/copy';
import { parseEnv } from '@/lib/env';
import { createEmailTransport } from '@/modules/accounts/email';

const BASE = {
  NODE_ENV: 'test',
  APP_URL: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://microapp:microapp@127.0.0.1:5433/microapp_studio_test',
  BETTER_AUTH_SECRET: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4',
  EMAIL_FROM: 'MicroApp Studio <noreply@example.test>',
  SUPPORT_EMAIL: 'support@example.test',
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('email transports', () => {
  it('console writes only the magic link URL and newline', async () => {
    const env = parseEnv({ ...BASE, EMAIL_TRANSPORT: 'console' });
    const writes: string[] = [];
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation(((chunk: string | Uint8Array) => {
      writes.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
      return true;
    }) as typeof process.stdout.write);
    const transport = createEmailTransport(env);
    await transport.sendMagicLink({
      to: 'user@example.com',
      url: 'http://localhost:3000/api/auth/magic-link/verify?token=abc',
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(writes.join('')).toBe('http://localhost:3000/api/auth/magic-link/verify?token=abc\n');
  });

  it('file writes JSON atomically into EMAIL_OUTBOX_DIR', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'microapp-outbox-'));
    try {
      const env = parseEnv({
        ...BASE,
        EMAIL_TRANSPORT: 'file',
        EMAIL_OUTBOX_DIR: dir,
      });
      const transport = createEmailTransport(env);
      const url = 'http://localhost:3000/api/auth/magic-link/verify?token=file-token';
      await transport.sendMagicLink({ to: 'file@example.com', url });
      const files = await readdir(dir);
      expect(files).toHaveLength(1);
      expect(files[0]).not.toMatch(/\.tmp$/);
      const payload = JSON.parse(await readFile(join(dir, files[0]!), 'utf8')) as Record<
        string,
        unknown
      >;
      expect(Object.keys(payload).sort()).toEqual(['createdAt', 'to', 'url']);
      expect(payload.to).toBe('file@example.com');
      expect(payload.url).toBe(url);
      expect(typeof payload.createdAt).toBe('string');
      expect(Number.isNaN(Date.parse(String(payload.createdAt)))).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('resend posts expected payload with bearer key and throws on non-2xx', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'email-1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const env = parseEnv({
      ...BASE,
      NODE_ENV: 'production',
      EMAIL_TRANSPORT: 'resend',
      RESEND_API_KEY: 're_test_key',
    });
    const transport = createEmailTransport(env);
    const url = 'https://app.example/auth/verify?token=resend-token';
    await transport.sendMagicLink({ to: 'resend@example.com', url });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe('https://api.resend.com/emails');
    expect(call[1].method).toBe('POST');
    expect(call[1].headers).toMatchObject({
      Authorization: 'Bearer re_test_key',
      'Content-Type': 'application/json',
    });
    expect(call[1].signal).toBeInstanceOf(AbortSignal);
    expect(call[1].signal?.aborted).toBe(false);
    const body = JSON.parse(String(call[1].body)) as Record<string, string>;
    expect(body.from).toBe('MicroApp Studio <noreply@example.test>');
    expect(body.to).toBe('resend@example.com');
    expect(body.subject).toBe(copy.email.subject);
    expect(body.text).toBe(interpolate(copy.email.text, { url }));
    expect(body.text).toContain(url);

    fetchMock.mockResolvedValueOnce(new Response('error', { status: 503 }));
    await expect(
      transport.sendMagicLink({ to: 'resend@example.com', url }),
    ).rejects.toThrow('Resend email request failed with status 503');
  });

  it('passes a 10-second timeout signal to Resend fetch and aborts stalled requests', async () => {
    const controller = new AbortController();
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (!signal) {
            reject(new Error('missing abort signal'));
            return;
          }
          signal.addEventListener('abort', () => {
            reject(new DOMException('The operation timed out', 'TimeoutError'));
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const env = parseEnv({
      ...BASE,
      NODE_ENV: 'production',
      EMAIL_TRANSPORT: 'resend',
      RESEND_API_KEY: 're_test_key',
    });
    const transport = createEmailTransport(env);

    const pending = transport.sendMagicLink({
      to: 'slow@example.com',
      url: 'https://app.example/auth/verify?token=slow-token',
    });
    expect(timeoutSpy).toHaveBeenCalledWith(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.signal).toBe(controller.signal);

    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'TimeoutError' });
  });
});
