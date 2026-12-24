import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from '@/db/client';
import { copy } from '@/lib/copy';
import { getEnv } from '@/lib/env';
import { requestMagicLink } from '@/modules/accounts/server/login';
import {
  RATE_LIMIT_RULES,
  buildRateLimitKey,
  consumeMagicLinkRateLimits,
  consumePublicSubmitRateLimits,
  consumeRateLimit,
  getClientIp,
  normalizeEmail,
} from '@/modules/security/rate-limit';
import { resetDatabase } from '../helpers/reset-db';

const NOW = new Date('2026-01-15T10:02:00.000Z');

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PostgreSQL fixed-window rate limits', () => {
  it('enforces the 5-per-15-minute magic-link email window and rolls to a new window', async () => {
    const rule = RATE_LIMIT_RULES.magicLinkEmail;
    const secret = getEnv().BETTER_AUTH_SECRET;
    const decisions = [];
    for (let index = 0; index < 6; index += 1) {
      decisions.push(await consumeRateLimit(rule, 'user@example.com', { now: NOW, random: () => 0.5 }));
    }
    expect(decisions.slice(0, 5).every((decision) => decision.allowed)).toBe(true);
    expect(decisions.slice(0, 5).map((decision) => decision.count)).toEqual([1, 2, 3, 4, 5]);
    expect(decisions[5]).toMatchObject({ allowed: false, count: 6, limit: 5 });
    expect(decisions[5]?.resetAt.getTime()).toBe(
      Math.floor(NOW.getTime() / rule.windowMs) * rule.windowMs + rule.windowMs,
    );

    const rows = await sql<
      { scope: string; key: string; window_start: Date | string; count: number }[]
    >`SELECT scope, key, window_start, count FROM rate_limits`;
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row?.scope).toBe('magic-link-email');
    expect(row?.count).toBe(6);
    const rowWindowStart =
      row?.window_start instanceof Date ? row.window_start : new Date(row?.window_start ?? 0);
    expect(rowWindowStart.getTime()).toBe(
      Math.floor(NOW.getTime() / rule.windowMs) * rule.windowMs,
    );
    expect(row?.key).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.key).toBe(buildRateLimitKey('magic-link-email', 'user@example.com', secret));
    expect(row?.key).not.toContain('user@example.com');
    expect(JSON.stringify(row)).not.toContain('user@example.com');

    const nextWindow = new Date(NOW.getTime() + rule.windowMs);
    const nextDecision = await consumeRateLimit(rule, 'user@example.com', {
      now: nextWindow,
      random: () => 0.5,
    });
    expect(nextDecision.allowed).toBe(true);
    expect(nextDecision.count).toBe(1);
    const allRows = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM rate_limits`;
    expect(allRows[0]?.count).toBe(2);
  });

  it('isolates email identifiers and scopes with deterministic HMAC-SHA256 keys', async () => {
    const first = await consumeRateLimit(RATE_LIMIT_RULES.magicLinkEmail, 'satu@example.com', {
      now: NOW,
      random: () => 0.5,
    });
    const second = await consumeRateLimit(RATE_LIMIT_RULES.magicLinkEmail, 'dua@example.com', {
      now: NOW,
      random: () => 0.5,
    });
    const sameKeyAgain = buildRateLimitKey('magic-link-email', 'satu@example.com');
    const otherScope = buildRateLimitKey('magic-link-ip', 'satu@example.com');
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(sameKeyAgain).toMatch(/^[0-9a-f]{64}$/);
    expect(sameKeyAgain).not.toBe(otherScope);
    expect(normalizeEmail('  User@Example.COM ')).toBe('user@example.com');
  });

  it('extracts client IP from X-Real-IP or rightmost valid XFF hop and ignores spoofed leftmost chains', async () => {
    expect(getClientIp(new Headers({ 'x-forwarded-for': '203.0.113.50, 10.0.0.1' }))).toBe(
      '10.0.0.1',
    );
    expect(
      getClientIp(
        new Headers({
          'x-real-ip': '198.51.100.77',
          'x-forwarded-for': '203.0.113.50, 10.0.0.1',
        }),
      ),
    ).toBe('198.51.100.77');
    expect(getClientIp(new Headers())).toBe('unknown');
    expect(getClientIp(new Headers({ 'x-forwarded-for': ' , unknown ' }))).toBe('unknown');
    expect(
      getClientIp(
        new Headers({
          'x-real-ip': 'not an ip',
          'x-forwarded-for': 'spoofed, garbage;value, 10.0.0.2',
        }),
      ),
    ).toBe('10.0.0.2');
    expect(getClientIp(new Headers({ 'x-forwarded-for': '1.2.3.4, invalid' }))).toBe('1.2.3.4');
  });

  it('enforces 20 magic-link requests per hour on the trusted IP even when leftmost XFF is spoofed', async () => {
    let lastAllowed = true;
    for (let index = 0; index < 20; index += 1) {
      const result = await consumeMagicLinkRateLimits({
        email: `bulk-${index}@example.com`,
        headers: new Headers({
          'x-real-ip': '203.0.113.50',
          'x-forwarded-for': `192.0.2.${index}, 10.0.0.1`,
        }),
        now: NOW,
      });
      lastAllowed = result.allowed;
    }
    expect(lastAllowed).toBe(true);
    const limited = await consumeMagicLinkRateLimits({
      email: 'bulk-21@example.com',
      headers: new Headers({
        'x-real-ip': '203.0.113.50',
        'x-forwarded-for': '198.51.100.200',
      }),
      now: NOW,
    });
    expect(limited.allowed).toBe(false);
    expect(limited.ip.count).toBe(21);
    expect(limited.email.allowed).toBe(true);

    const ipRows = await sql<{ key: string; count: number }[]>`
      SELECT key, count FROM rate_limits WHERE scope = 'magic-link-ip'
    `;
    expect(ipRows).toHaveLength(1);
    expect(ipRows[0]?.count).toBe(21);
    expect(ipRows[0]?.key).toBe(buildRateLimitKey('magic-link-ip', '203.0.113.50'));
    expect(ipRows[0]?.key).not.toContain('203.0.113.50');
  });

  it('uses the PostgreSQL limiter in login core and skips email delivery when limited', async () => {
    expect(copy.errors.action.RATE_LIMITED).toBe(
      'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.',
    );
    const writes: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation(((chunk: string | Uint8Array) => {
      writes.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
      return true;
    }) as typeof process.stdout.write);

    const headers = new Headers({
      'x-forwarded-for': '198.51.100.30',
      'user-agent': 'RateLimit-Test/1.0',
    });
    for (let index = 0; index < 5; index += 1) {
      const result = await requestMagicLink({
        email: 'limited@example.com',
        next: '/studio',
        headers,
        now: NOW,
      });
      expect(result).toEqual({ ok: true, data: null });
    }
    const deliveryWrites = writes.length;
    const limited = await requestMagicLink({
      email: '  Limited@Example.COM ',
      next: '/studio',
      headers,
      now: NOW,
    });
    expect(limited).toEqual({ ok: false, code: 'RATE_LIMITED' });
    expect(writes.length).toBe(deliveryWrites);
    const verificationCount = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM verification
    `;
    expect(verificationCount[0]?.count).toBe(5);
  });

  it('enforces public submit 10/minute and 60/hour windows isolated per app', async () => {
    const ip = '198.51.100.20';
    const appId = '11111111-1111-4111-8111-111111111111';
    for (let index = 0; index < 10; index += 1) {
      const decision = await consumePublicSubmitRateLimits({ ip, appId, now: NOW });
      expect(decision.allowed).toBe(true);
      expect(decision.minute.count).toBe(index + 1);
    }
    const limitedMinute = await consumePublicSubmitRateLimits({ ip, appId, now: NOW });
    expect(limitedMinute.allowed).toBe(false);

    const otherApp = await consumePublicSubmitRateLimits({
      ip,
      appId: '22222222-2222-4222-8222-222222222222',
      now: NOW,
    });
    expect(otherApp.allowed).toBe(true);
    expect(otherApp.minute.count).toBe(1);

    const hourKey = buildRateLimitKey(
      RATE_LIMIT_RULES.publicSubmitHour.scope,
      `${ip}\0${appId}`,
    );
    expect(hourKey).not.toContain(ip);
    expect(hourKey).not.toContain(appId);

    const hourRule = RATE_LIMIT_RULES.publicSubmitHour;
    const identifier = `${ip}\0${appId}`;
    for (let index = 0; index < 59; index += 1) {
      await consumeRateLimit(hourRule, identifier, { now: NOW, random: () => 0.5 });
    }
    const hourLimited = await consumeRateLimit(hourRule, identifier, {
      now: NOW,
      random: () => 0.5,
    });
    expect(hourLimited.count).toBeGreaterThan(hourRule.limit);
    expect(hourLimited.allowed).toBe(false);
  });

  it('opportunistically deletes rate limit rows older than 24 hours', async () => {
    const oldStart = new Date(NOW.getTime() - 25 * 60 * 60 * 1000).toISOString();
    const recentStart = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
    await sql`
      INSERT INTO rate_limits (scope, key, window_start, count)
      VALUES ('cleanup', 'old-key', ${oldStart}::timestamptz, 2), ('cleanup', 'recent-key', ${recentStart}::timestamptz, 2)
    `;
    await consumeRateLimit(
      { scope: 'cleanup-consume', windowMs: 60_000, limit: 5 },
      'identifier',
      { now: NOW, random: () => 0 },
    );
    const remaining = await sql<{ key: string }[]>`
      SELECT key FROM rate_limits WHERE scope = 'cleanup' ORDER BY key
    `;
    expect(remaining.map((row) => row.key)).toEqual(['recent-key']);
  });
});
