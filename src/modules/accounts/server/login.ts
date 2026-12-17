import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { copy } from '@/lib/copy';
import { getEnv } from '@/lib/env';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { consumeMagicLinkRateLimits } from '@/modules/security/rate-limit';
import { auth } from '../auth';
import { safeNext } from '../next';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface MagicLinkRequestInput {
  email: string;
  next?: string | null;
  headers: Headers;
  now?: Date;
}

export async function requestMagicLink(input: MagicLinkRequestInput): Promise<ActionResult<null>> {
  const rawEmail = typeof input.email === 'string' ? input.email.trim() : '';
  if (rawEmail.length === 0) {
    return actionFail('VALIDATION', { email: copy.validation.field.required });
  }
  const email = rawEmail.toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return actionFail('VALIDATION', { email: copy.validation.field.invalidEmail });
  }

  const callbackURL = safeNext(input.next, getEnv().APP_URL);

  let rateLimit;
  try {
    rateLimit = await consumeMagicLinkRateLimits({
      email,
      headers: input.headers,
      now: input.now,
    });
  } catch (error) {
    getLogger().error(
      { err: sanitizeError(error), route: '/login' },
      'magic link rate limit failed',
    );
    return actionFail('INTERNAL');
  }
  if (!rateLimit.allowed) {
    return actionFail('RATE_LIMITED');
  }

  try {
    await auth.api.signInMagicLink({
      body: {
        email,
        name: '',
        callbackURL,
        errorCallbackURL: '/login?status=invalid',
      },
      headers: input.headers,
    });
  } catch (error) {
    getLogger().error(
      { err: sanitizeError(error), route: '/login' },
      'magic link email delivery failed',
    );
  }

  return actionOk(null);
}
