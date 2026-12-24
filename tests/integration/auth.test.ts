import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from '@/db/client';
import { copy } from '@/lib/copy';
import { getEnv } from '@/lib/env';
import { getLogger } from '@/lib/logger';
import { auth } from '@/modules/accounts/auth';
import { GET as authRouteGet, POST as authRoutePost } from '@/app/api/auth/[...all]/route';
import { requestMagicLink } from '@/modules/accounts/server/login';
import {
  signInWithPassword,
  signUpWithPassword,
  updateAccountPassword,
} from '@/modules/accounts/server/password';
import { resetDatabase } from '../helpers/reset-db';

const APP_URL = getEnv().APP_URL;

function baseHeaders(ip = '203.0.113.10'): Headers {
  return new Headers({
    'x-forwarded-for': ip,
    'user-agent': 'MicroApp-Test-Agent/1.0',
  });
}

interface CaptureResult {
  result: Awaited<ReturnType<typeof requestMagicLink>>;
  url: string | null;
  stdout: string;
}

async function captureRequest(
  email: string,
  options: { next?: string | null; headers?: Headers } = {},
): Promise<CaptureResult> {
  const chunks: string[] = [];
  const spy = vi.spyOn(process.stdout, 'write').mockImplementation(((chunk: string | Uint8Array) => {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write);
  let result: Awaited<ReturnType<typeof requestMagicLink>>;
  try {
    result = await requestMagicLink({
      email,
      next: options.next ?? null,
      headers: options.headers ?? baseHeaders(),
    });
  } finally {
    spy.mockRestore();
  }
  const stdout = chunks.join('');
  const line = stdout
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${APP_URL}/api/auth/magic-link/verify`));
  return { result, url: line ?? null, stdout };
}

async function verifyLink(url: string, headers: Headers = baseHeaders()): Promise<Response> {
  return auth.handler(
    new Request(url, {
      method: 'GET',
      headers,
    }),
  );
}

function setCookies(response: Response): string[] {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  const raw = response.headers.get('set-cookie');
  return raw ? raw.split(/,(?=\s*[^;=]+=)/) : [];
}

function sessionCookiePair(response: Response): {
  cookie: string;
  raw: string;
} {
  const cookie = setCookies(response).find((item) => item.includes('session_token='));
  expect(cookie, 'session cookie').toBeDefined();
  const raw = cookie ?? '';
  const pair = raw.split(';')[0] ?? '';
  return { cookie: pair, raw };
}

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('magic link auth', () => {
  it('stores a hashed one-time token and creates a DB session with private IP/UA fields', async () => {
    const email = 'new-user@example.com';
    const { result, url } = await captureRequest(email);
    expect(result).toEqual({ ok: true, data: null });
    expect(url).not.toBeNull();
    const link = new URL(url ?? '');
    const token = link.searchParams.get('token');
    expect(token).toBeTruthy();
    expect(link.searchParams.get('callbackURL')).toBe('/studio');
    expect(link.searchParams.get('errorCallbackURL')).toBe('/login?status=invalid');

    const identifier = `magic-link:${tokenHash(token ?? '')}`;
    const verificationRows = await sql<
      { identifier: string; value: string; expires_at: Date | string }[]
    >`SELECT identifier, value, expires_at FROM verification WHERE identifier = ${identifier}`;
    expect(verificationRows).toHaveLength(1);
    const verification = verificationRows[0];
    expect(verification?.identifier).not.toContain(token);
    expect(verification?.value).not.toContain(token ?? 'invalid-token');
    expect(verification?.value).toContain(email);
    const verificationExpiry =
      verification?.expires_at instanceof Date
        ? verification.expires_at
        : new Date(verification?.expires_at ?? 0);
    const expiryMs = verificationExpiry.getTime() - Date.now();
    expect(expiryMs).toBeGreaterThan(10 * 60 * 1000);
    expect(expiryMs).toBeLessThan(16 * 60 * 1000);

    const response = await verifyLink(url ?? '', new Headers({
      'x-forwarded-for': '198.51.100.7, 10.0.0.1',
      'user-agent': 'Odd-Browser/9.9',
    }));
    expect([302, 303, 307]).toContain(response.status);
    const location = response.headers.get('location');
    expect(location).toBeTruthy();
    const redirected = new URL(location ?? '/', APP_URL);
    expect(redirected.pathname).toBe('/studio');
    expect(redirected.origin).toBe(APP_URL);

    const { cookie, raw } = sessionCookiePair(response);
    const lowerCookie = raw.toLowerCase();
    expect(lowerCookie).toContain('httponly');
    expect(lowerCookie).toContain('samesite=lax');
    expect(lowerCookie).toContain('path=/');

    const users = await sql<
      { id: string; email: string; name: string; email_verified: boolean; studio_theme: string }[]
    >`SELECT id, email, name, email_verified, studio_theme FROM "user" WHERE email = ${email}`;
    expect(users).toHaveLength(1);
    expect(users[0]?.name).toBe('');
    expect(users[0]?.email_verified).toBe(true);
    expect(users[0]?.studio_theme).toBe('light');
    const userId = users[0]?.id ?? '';
    expect(userId).not.toBe('');

    const sessions = await sql<
      {
        token: string;
        ip_address: string | null;
        user_agent: string | null;
        expires_at: Date | string;
      }[]
    >`SELECT token, ip_address, user_agent, expires_at FROM "session" WHERE user_id = ${userId}`;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.ip_address).toBeNull();
    expect(sessions[0]?.user_agent).toBeNull();
    const sessionExpiry =
      sessions[0]?.expires_at instanceof Date
        ? sessions[0].expires_at
        : new Date(sessions[0]?.expires_at ?? 0);
    const sessionDays = (sessionExpiry.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    expect(sessionDays).toBeGreaterThan(29.8);
    expect(sessionDays).toBeLessThan(30.2);

    const sessionLookup = await auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    expect(sessionLookup?.user.email).toBe(email);
    expect(sessionLookup?.user.id).toBe(userId);

    const sessionCount = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "session"`;
    expect(sessionCount[0]?.count).toBe(1);
  });

  it('rejects reused and expired links through the invalid login callback without new sessions', async () => {
    const email = 'reuse@example.com';
    const first = await captureRequest(email);
    const link = first.url ?? '';
    const firstResponse = await verifyLink(link);
    expect([302, 303, 307]).toContain(firstResponse.status);

    const secondResponse = await verifyLink(link);
    expect([302, 303, 307]).toContain(secondResponse.status);
    const secondLocation = new URL(secondResponse.headers.get('location') ?? '/', APP_URL);
    expect(secondLocation.pathname).toBe('/login');
    expect(secondLocation.searchParams.get('status')).toBe('invalid');
    expect(secondLocation.searchParams.get('error')).toBe('INVALID_TOKEN');

    const second = await captureRequest('expired@example.com');
    const secondUrl = new URL(second.url ?? '');
    const token = secondUrl.searchParams.get('token') ?? '';
    const identifier = `magic-link:${tokenHash(token)}`;
    await sql`UPDATE verification SET expires_at = ${new Date(Date.now() - 60_000).toISOString()}::timestamptz WHERE identifier = ${identifier}`;
    const expiredResponse = await verifyLink(second.url ?? '');
    const expiredLocation = new URL(expiredResponse.headers.get('location') ?? '/', APP_URL);
    expect(expiredLocation.pathname).toBe('/login');
    expect(expiredLocation.searchParams.get('status')).toBe('invalid');

    const userCount = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "user"`;
    const sessionCount = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "session"`;
    expect(userCount[0]?.count).toBe(1);
    expect(sessionCount[0]?.count).toBe(1);

    const resent = await captureRequest('expired@example.com');
    expect(resent.result).toEqual({ ok: true, data: null });
    const resentResponse = await verifyLink(resent.url ?? '');
    const resentLocation = new URL(resentResponse.headers.get('location') ?? '/', APP_URL);
    expect(resentLocation.pathname).toBe('/studio');
    const sessionCountAfter = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "session"`;
    expect(sessionCountAfter[0]?.count).toBe(2);
  });

  it('creates accounts only once for new and existing email with a uniform response', async () => {
    const email = 'existing@example.com';
    const first = await captureRequest(email);
    expect(first.result).toEqual({ ok: true, data: null });
    await verifyLink(first.url ?? '');
    const second = await captureRequest('  Existing@Example.com ');
    expect(second.result).toEqual({ ok: true, data: null });
    expect(second.url).not.toBeNull();

    const users = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "user"`;
    expect(users[0]?.count).toBe(1);
    await verifyLink(second.url ?? '');
    const usersAfter = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "user"`;
    const sessions = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "session"`;
    expect(usersAfter[0]?.count).toBe(1);
    expect(sessions[0]?.count).toBe(2);
  });

  it('preserves safe relative next paths and falls back for unsafe values', async () => {
    const next = '/studio/new?template=intake-klien';
    const captured = await captureRequest('safe-next@example.com', { next });
    const link = new URL(captured.url ?? '');
    expect(link.searchParams.get('callbackURL')).toBe(next);
    const response = await verifyLink(captured.url ?? '');
    const location = new URL(response.headers.get('location') ?? '/', APP_URL);
    expect(`${location.pathname}${location.search}`).toBe(next);

    const unsafe = await captureRequest('unsafe-next@example.com', {
      next: '//evil.example/phish',
      headers: baseHeaders('203.0.113.11'),
    });
    const unsafeLink = new URL(unsafe.url ?? '');
    expect(unsafeLink.searchParams.get('callbackURL')).toBe('/studio');
    const unsafeResponse = await verifyLink(unsafe.url ?? '');
    const unsafeLocation = new URL(unsafeResponse.headers.get('location') ?? '/', APP_URL);
    expect(unsafeLocation.pathname).toBe('/studio');
    expect(unsafeLocation.origin).toBe(APP_URL);
  });

  it('sign out invalidates the session and clears the session cookie', async () => {
    const captured = await captureRequest('signout@example.com');
    const loginResponse = await verifyLink(captured.url ?? '');
    const { cookie } = sessionCookiePair(loginResponse);
    expect(cookie).not.toBe('');

    const signOutResponse = await authRoutePost(
      new Request(`${APP_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: new Headers({
          cookie,
          origin: APP_URL,
          'content-type': 'application/json',
        }),
        body: '{}',
      }),
    );
    expect(signOutResponse.headers.get('cache-control')).toBe('no-store');
    const cleared = setCookies(signOutResponse).filter((item) => item.includes('session_token='));
    expect(cleared.length).toBeGreaterThan(0);
    for (const item of cleared) {
      expect(item).toMatch(/max-age=0|expires=thu, 01 jan 1970/i);
    }
    const rows = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "session"`;
    expect(rows[0]?.count).toBe(0);
    const lookup = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(lookup).toBeNull();
  });

  it('validates email before rate limiting and returns uniform success on delivery failure without leaking PII', async () => {
    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation((() => true) as typeof process.stdout.write);
    const invalid = await requestMagicLink({
      email: 'not-an-email',
      next: null,
      headers: baseHeaders(),
    });
    expect(invalid).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { email: copy.validation.field.invalidEmail },
    });
    expect(stdoutSpy).not.toHaveBeenCalled();
    const limits = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM rate_limits`;
    expect(limits[0]?.count).toBe(0);

    stdoutSpy.mockRestore();
    const email = 'failure@example.com';
    const signInSpy = vi
      .spyOn(auth.api, 'signInMagicLink')
      .mockRejectedValueOnce(new Error(`delivery failed for ${email} token=secret-token-value`));
    const logSpy = vi.spyOn(getLogger(), 'error');
    const result = await requestMagicLink({
      email,
      next: null,
      headers: baseHeaders('203.0.113.12'),
    });
    expect(result).toEqual({ ok: true, data: null });
    expect(signInSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalled();
    const logged = JSON.stringify(logSpy.mock.calls);
    expect(logged).not.toContain(email);
    expect(logged).not.toContain('secret-token-value');
    expect(logged).toContain('[redacted-email]');
  });
});

describe('Better Auth HTTP route allowlist', () => {
  it('rejects POST magic-link and profile mutation endpoints without sending email or mutating users', async () => {
    const writes: string[] = [];
    const stdoutSpy = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(((chunk: string | Uint8Array) => {
        writes.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
        return true;
      }) as typeof process.stdout.write);

    const blockedPaths = [
      '/api/auth/sign-in/magic-link',
      '/api/auth/update-user',
      '/api/auth/delete-user',
      '/api/auth/change-email',
      '/api/auth/change-password',
      '/api/auth/update-password',
      '/api/auth/ok',
    ];
    for (const path of blockedPaths) {
      const response = await authRoutePost(
        new Request(`${APP_URL}${path}`, {
          method: 'POST',
          headers: new Headers({
            origin: APP_URL,
            'content-type': 'application/json',
          }),
          body: JSON.stringify({ email: 'attacker@example.com', name: 'Attacker' }),
        }),
      );
      expect(response.status, path).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
    }

    for (const path of [
      '/api/auth/sign-in/magic-link',
      '/api/auth/update-user',
      '/api/auth/ok',
    ]) {
      const response = await authRouteGet(
        new Request(`${APP_URL}${path}`, { method: 'GET' }),
      );
      expect(response.status, path).toBe(404);
    }

    stdoutSpy.mockRestore();
    expect(writes.join('')).not.toContain('/api/auth/magic-link/verify');
    const verificationCount = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM verification`;
    expect(verificationCount[0]?.count).toBe(0);
    const userCount = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "user"`;
    expect(userCount[0]?.count).toBe(0);
  });

  it('allows GET magic-link verify and get-session and POST sign-out through the handler with no-store', async () => {
    const sessionResponse = await authRouteGet(
      new Request(`${APP_URL}/api/auth/get-session`, { method: 'GET' }),
    );
    expect(sessionResponse.status).toBe(200);
    expect(sessionResponse.headers.get('cache-control')).toBe('no-store');
    expect(await sessionResponse.json()).toBeNull();

    const invalidVerify = await authRouteGet(
      new Request(`${APP_URL}/api/auth/magic-link/verify?token=does-not-exist`, { method: 'GET' }),
    );
    expect([302, 303, 307]).toContain(invalidVerify.status);
    expect(invalidVerify.headers.get('cache-control')).toBe('no-store');

    const captured = await captureRequest('route-allowlist@example.com');
    const verified = await verifyLink(captured.url ?? '');
    const { cookie } = sessionCookiePair(verified);

    const signedOut = await authRoutePost(
      new Request(`${APP_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: new Headers({
          cookie,
          origin: APP_URL,
          'content-type': 'application/json',
        }),
        body: '{}',
      }),
    );
    expect(signedOut.status).toBe(200);
    expect(signedOut.headers.get('cache-control')).toBe('no-store');
    const rows = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "session"`;
    expect(rows[0]?.count).toBe(0);
  });
});

describe('email + password auth', () => {
  it('signs up with a hashed password, normalizes email, and signs in with password', async () => {
    const next = '/studio/new?template=intake-klien';
    const signUp = await signUpWithPassword({
      name: 'Sari',
      email: '  Password.User@Example.com ',
      password: 'RahasiaSekali123',
      next,
      headers: baseHeaders('203.0.113.40'),
    });
    expect(signUp).toEqual({ ok: true, data: { next } });

    const users = await sql<
      { id: string; email: string; name: string; studio_theme: string }[]
    >`SELECT id, email, name, studio_theme FROM "user" WHERE email = 'password.user@example.com'`;
    expect(users).toHaveLength(1);
    expect(users[0]?.name).toBe('Sari');
    expect(users[0]?.studio_theme).toBe('light');
    const userId = users[0]?.id ?? '';

    const accounts = await sql<
      { provider_id: string; account_id: string; password: string | null }[]
    >`SELECT provider_id, account_id, password FROM account WHERE user_id = ${userId}`;
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.provider_id).toBe('credential');
    expect(accounts[0]?.password).toBeTruthy();
    expect(accounts[0]?.password).not.toContain('RahasiaSekali123');

    const sessionsAfterSignUp = await sql<
      { ip_address: string | null; user_agent: string | null }[]
    >`SELECT ip_address, user_agent FROM "session" WHERE user_id = ${userId}`;
    expect(sessionsAfterSignUp).toHaveLength(1);
    expect(sessionsAfterSignUp[0]?.ip_address).toBeNull();
    expect(sessionsAfterSignUp[0]?.user_agent).toBeNull();

    const signIn = await signInWithPassword({
      email: 'PASSWORD.USER@example.com',
      password: 'RahasiaSekali123',
      next: '//evil.example/phish',
      headers: baseHeaders('203.0.113.41'),
    });
    expect(signIn).toEqual({ ok: true, data: { next: '/studio' } });
    const sessionsAfterSignIn = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM "session" WHERE user_id = ${userId}
    `;
    expect(sessionsAfterSignIn[0]?.count).toBe(2);
  });

  it('uses a uniform invalid-credentials error and validates sign-up input', async () => {
    const created = await signUpWithPassword({
      name: '',
      email: 'user@example.com',
      password: 'RahasiaSekali123',
      next: null,
      headers: baseHeaders('203.0.113.50'),
    });
    expect(created).toEqual({ ok: true, data: { next: '/studio' } });
    const users = await sql<{ name: string }[]>`SELECT name FROM "user" WHERE email = 'user@example.com'`;
    expect(users[0]?.name).toBe('user');

    const wrongPassword = await signInWithPassword({
      email: 'user@example.com',
      password: 'salah-sekali',
      next: null,
      headers: baseHeaders('203.0.113.51'),
    });
    expect(wrongPassword).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { form: copy.passwordAuth.invalidCredentials },
    });
    const unknownEmail = await signInWithPassword({
      email: 'missing@example.com',
      password: 'RahasiaSekali123',
      next: null,
      headers: baseHeaders('203.0.113.52'),
    });
    expect(unknownEmail).toEqual(wrongPassword);

    const duplicate = await signUpWithPassword({
      name: 'Lain',
      email: 'user@example.com',
      password: 'RahasiaLain123',
      next: null,
      headers: baseHeaders('203.0.113.53'),
    });
    expect(duplicate).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { email: copy.passwordAuth.emailTaken },
    });

    const shortPassword = await signUpWithPassword({
      name: '',
      email: 'short@example.com',
      password: 'pendek',
      next: null,
      headers: baseHeaders('203.0.113.54'),
    });
    expect(shortPassword).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { password: copy.passwordAuth.passwordTooShort },
    });

    const invalidEmail = await signInWithPassword({
      email: 'bukan-email',
      password: 'apapun123',
      next: null,
      headers: baseHeaders('203.0.113.55'),
    });
    expect(invalidEmail).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { email: copy.validation.field.invalidEmail },
    });

    const emptyPassword = await signInWithPassword({
      email: 'user@example.com',
      password: '',
      next: null,
      headers: baseHeaders('203.0.113.56'),
    });
    expect(emptyPassword).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { password: copy.passwordAuth.passwordRequired },
    });
  });

  it('rate limits repeated password sign-in attempts per email', async () => {
    await signUpWithPassword({
      name: 'Rate',
      email: 'rate@example.com',
      password: 'RahasiaSekali123',
      next: null,
      headers: baseHeaders('203.0.113.60'),
    });
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const result = await signInWithPassword({
        email: 'rate@example.com',
        password: 'salah-terus',
        next: null,
        headers: baseHeaders(`203.0.113.${61 + attempt}`),
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('VALIDATION');
    }
    const limited = await signInWithPassword({
      email: 'rate@example.com',
      password: 'RahasiaSekali123',
      next: null,
      headers: baseHeaders('203.0.113.90'),
    });
    expect(limited).toEqual({ ok: false, code: 'RATE_LIMITED' });
    const rows = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM rate_limits WHERE scope = 'password-signin-email'
    `;
    expect(rows[0]?.count).toBe(1);
  });

  it('keeps password HTTP endpoints blocked by the auth route allowlist', async () => {
    for (const path of ['/api/auth/sign-in/email', '/api/auth/sign-up/email']) {
      const response = await authRoutePost(
        new Request(`${APP_URL}${path}`, {
          method: 'POST',
          headers: new Headers({ origin: APP_URL, 'content-type': 'application/json' }),
          body: JSON.stringify({
            email: 'attacker@example.com',
            password: 'RahasiaSekali123',
            name: 'Attacker',
          }),
        }),
      );
      expect(response.status, path).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
    }
    const userCount = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "user"`;
    expect(userCount[0]?.count).toBe(0);
    const sessionCount = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "session"`;
    expect(sessionCount[0]?.count).toBe(0);
  });

  it('sets a first password for a magic-link account and changes it with the current password', async () => {
    const captured = await captureRequest('set-password@example.com');
    const verified = await verifyLink(captured.url ?? '');
    const { cookie } = sessionCookiePair(verified);
    const users = await sql<{ id: string }[]>`
      SELECT id FROM "user" WHERE email = 'set-password@example.com'
    `;
    const userId = users[0]?.id ?? '';
    const authHeaders = new Headers({
      cookie,
      'x-forwarded-for': '203.0.113.100',
    });

    const setResult = await updateAccountPassword(userId, {
      newPassword: 'SandiPertama123',
      email: 'set-password@example.com',
      headers: authHeaders,
    });
    expect(setResult).toEqual({ ok: true, data: { hasPassword: true } });

    const signIn = await signInWithPassword({
      email: 'set-password@example.com',
      password: 'SandiPertama123',
      next: null,
      headers: baseHeaders('203.0.113.101'),
    });
    expect(signIn).toEqual({ ok: true, data: { next: '/studio' } });

    const wrongCurrent = await updateAccountPassword(userId, {
      currentPassword: 'bukan-sandi-ini',
      newPassword: 'SandiKedua456',
      email: 'set-password@example.com',
      headers: authHeaders,
    });
    expect(wrongCurrent).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { currentPassword: copy.settings.wrongCurrentPassword },
    });

    const changed = await updateAccountPassword(userId, {
      currentPassword: 'SandiPertama123',
      newPassword: 'SandiKedua456',
      email: 'set-password@example.com',
      headers: authHeaders,
    });
    expect(changed).toEqual({ ok: true, data: { hasPassword: true } });

    const oldPassword = await signInWithPassword({
      email: 'set-password@example.com',
      password: 'SandiPertama123',
      next: null,
      headers: baseHeaders('203.0.113.102'),
    });
    expect(oldPassword.ok).toBe(false);
    const newPassword = await signInWithPassword({
      email: 'set-password@example.com',
      password: 'SandiKedua456',
      next: null,
      headers: baseHeaders('203.0.113.103'),
    });
    expect(newPassword).toEqual({ ok: true, data: { next: '/studio' } });
  });
});
