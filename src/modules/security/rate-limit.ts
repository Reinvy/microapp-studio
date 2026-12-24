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
  passwordSignInEmail: { scope: 'password-signin-email', windowMs: 15 * 60 * 1000, limit: 8 },
  passwordSignInIp: { scope: 'password-signin-ip', windowMs: 15 * 60 * 1000, limit: 30 },
  passwordSignUpIp: { scope: 'password-signup-ip', windowMs: 60 * 60 * 1000, limit: 15 },
  passwordManageEmail: { scope: 'password-manage-email', windowMs: 15 * 60 * 1000, limit: 10 },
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

const IP_TOKEN_PATTERN = /^[0-9a-fA-F:.]{3,45}$/;

function isPlausibleIpToken(value: string): boolean {
  return value.length > 0 && !value.includes(' ') && IP_TOKEN_PATTERN.test(value);
}

/**
 * Resolves the client IP for rate limiting.
 * Prefer X-Real-IP (set by the edge proxy); otherwise take the LAST valid
 * X-Forwarded-For hop (closest trusted proxy appended entry), never the spoofable
 * leftmost client header. Production edge MUST overwrite X-Real-IP (see OPERATIONS.md).
 */
export function getClientIp(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp && isPlausibleIpToken(realIp)) {
    return realIp;
  }

  const forwarded = headers.get('x-forwarded-for');
  if (!forwarded) return 'unknown';
  const tokens = forwarded.split(',').map((token) => token.trim()).filter(Boolean);
  for (let index = tokens.length - 1; index >= 0; index -= 1) {
    const candidate = tokens[index];
    if (candidate !== undefined && isPlausibleIpToken(candidate)) {
      return candidate;
    }
  }
  return 'unknown';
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

export interface PasswordSignInLimitInput {
  email: string;
  headers: Headers;
  now?: Date;
}

export interface PasswordSignInLimitResult {
  allowed: boolean;
  email: RateLimitDecision;
  ip: RateLimitDecision;
}

export async function consumePasswordSignInRateLimits(
  input: PasswordSignInLimitInput,
): Promise<PasswordSignInLimitResult> {
  const email = await consumeRateLimit(
    RATE_LIMIT_RULES.passwordSignInEmail,
    normalizeEmail(input.email),
    { now: input.now },
  );
  const ip = await consumeRateLimit(RATE_LIMIT_RULES.passwordSignInIp, getClientIp(input.headers), {
    now: input.now,
  });
  return { allowed: email.allowed && ip.allowed, email, ip };
}

export interface PasswordSignUpLimitInput {
  headers: Headers;
  now?: Date;
}

export async function consumePasswordSignUpRateLimit(
  input: PasswordSignUpLimitInput,
): Promise<RateLimitDecision> {
  return consumeRateLimit(
    RATE_LIMIT_RULES.passwordSignUpIp,
    getClientIp(input.headers),
    { now: input.now },
  );
}

export interface PasswordManageLimitInput {
  email: string;
  now?: Date;
}

export async function consumePasswordManageRateLimit(
  input: PasswordManageLimitInput,
): Promise<RateLimitDecision> {
  return consumeRateLimit(
    RATE_LIMIT_RULES.passwordManageEmail,
    normalizeEmail(input.email),
    { now: input.now },
  );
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
