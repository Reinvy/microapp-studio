import { sql } from '@/db/client';
import { getEnv } from '@/lib/env';
import { rateLimitHmac } from '@/lib/security';

export interface RateLimitRule {
  scope: string;
  windowMs: number;
  limit: number;
}

export const RATE_LIMIT_RULES = {
  magicLinkEmail: { scope: 'magic-link-email', windowMs: 15 * 60 * 1000, limit: 5 },
  magicLinkIp: { scope: 'magic-link-ip', windowMs: 60 * 60 * 1000, limit: 20 },
  publicSubmitMinute: { scope: 'public-submit-minute', windowMs: 60 * 1000, limit: 10 },
  publicSubmitHour: { scope: 'public-submit-hour', windowMs: 60 * 60 * 1000, limit: 60 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitRuleName = keyof typeof RATE_LIMIT_RULES;

export interface RateLimitDecision {
  allowed: boolean;
  count: number;
  limit: number;
  resetAt: Date;
}

export interface RateLimitOptions {
  now?: Date;
  random?: () => number;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getClientIp(headers: Headers): string {
  const raw = headers.get('x-forwarded-for');
  if (!raw) return 'unknown';
  const first = raw.split(',')[0]?.trim();
  return first && first.length > 0 ? first : 'unknown';
}

export function buildRateLimitKey(
  scope: string,
  identifier: string,
  secret: string = getEnv().BETTER_AUTH_SECRET,
): string {
  return rateLimitHmac(secret, scope, identifier);
}

export async function consumeRateLimit(
  rule: RateLimitRule,
  normalizedIdentifier: string,
  options: RateLimitOptions = {},
): Promise<RateLimitDecision> {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const windowStartMs = Math.floor(nowMs / rule.windowMs) * rule.windowMs;
  const windowStart = new Date(windowStartMs);
  const key = buildRateLimitKey(rule.scope, normalizedIdentifier);

  const rows = await sql<{ count: number }[]>`
    INSERT INTO rate_limits (scope, key, window_start, count)
    VALUES (${rule.scope}, ${key}, ${windowStart.toISOString()}::timestamptz, 1)
    ON CONFLICT (scope, key, window_start)
    DO UPDATE SET count = rate_limits.count + 1
    RETURNING count
  `;
  const count = Number(rows[0]?.count ?? 0);

  const cleanupRoll = (options.random ?? Math.random)();
  if (cleanupRoll < 0.01) {
    const cutoff = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
    await sql`DELETE FROM rate_limits WHERE window_start < ${cutoff}::timestamptz`;
  }

  return {
    allowed: count <= rule.limit,
    count,
    limit: rule.limit,
    resetAt: new Date(windowStartMs + rule.windowMs),
  };
}

export interface MagicLinkLimitInput {
  email: string;
  headers: Headers;
  now?: Date;
}

export interface MagicLinkLimitResult {
  allowed: boolean;
  email: RateLimitDecision;
  ip: RateLimitDecision;
}

export async function consumeMagicLinkRateLimits(
  input: MagicLinkLimitInput,
): Promise<MagicLinkLimitResult> {
  const email = await consumeRateLimit(
    RATE_LIMIT_RULES.magicLinkEmail,
    normalizeEmail(input.email),
    { now: input.now },
  );
  const ip = await consumeRateLimit(RATE_LIMIT_RULES.magicLinkIp, getClientIp(input.headers), {
    now: input.now,
  });
  return { allowed: email.allowed && ip.allowed, email, ip };
}

export interface PublicSubmitLimitInput {
  ip: string;
  appId: string;
  now?: Date;
}

export interface PublicSubmitLimitResult {
  allowed: boolean;
  minute: RateLimitDecision;
  hour: RateLimitDecision;
}

export async function consumePublicSubmitRateLimits(
  input: PublicSubmitLimitInput,
): Promise<PublicSubmitLimitResult> {
  const identifier = `${input.ip}\0${input.appId}`;
  const minute = await consumeRateLimit(RATE_LIMIT_RULES.publicSubmitMinute, identifier, {
    now: input.now,
  });
  const hour = await consumeRateLimit(RATE_LIMIT_RULES.publicSubmitHour, identifier, {
    now: input.now,
  });
  return { allowed: minute.allowed && hour.allowed, minute, hour };
}
