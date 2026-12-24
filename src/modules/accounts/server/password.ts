import { and, eq } from 'drizzle-orm';
import { APIError } from 'better-auth/api';
import { db } from '@/db/client';
import { account } from '@/db/schema';
import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { copy } from '@/lib/copy';
import { getEnv } from '@/lib/env';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import {
  consumePasswordManageRateLimit,
  consumePasswordSignInRateLimits,
  consumePasswordSignUpRateLimit,
} from '@/modules/security/rate-limit';
import { auth } from '../auth';
import { safeNext } from '../next';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
const NAME_MAX_LENGTH = 80;

function normalizeEmailField(raw: string): { ok: true; email: string } | { ok: false; message: string } {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (trimmed.length === 0) {
    return { ok: false, message: copy.validation.field.required };
  }
  const email = trimmed.toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { ok: false, message: copy.validation.field.invalidEmail };
  }
  return { ok: true, email };
}

function validateNewPassword(raw: string): { ok: true; password: string } | { ok: false; message: string } {
  const password = typeof raw === 'string' ? raw : '';
  if (password.length === 0) {
    return { ok: false, message: copy.passwordAuth.passwordRequired };
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, message: copy.passwordAuth.passwordTooShort };
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, message: copy.passwordAuth.passwordTooLong };
  }
  return { ok: true, password };
}

function fallbackNameFromEmail(email: string): string {
  const local = email.split('@')[0]?.trim() ?? '';
  const cleaned = local.replace(/[._-]+/g, ' ').trim();
  return (cleaned.length > 0 ? cleaned : 'Pengguna').slice(0, NAME_MAX_LENGTH);
}

function logFailure(action: string, error: unknown): void {
  getLogger().error({ err: sanitizeError(error), action }, 'password auth failed');
}

function isInvalidCredentialError(error: unknown): boolean {
  if (!(error instanceof APIError)) return false;
  return (
    error.status === 'UNAUTHORIZED' ||
    error.status === 'BAD_REQUEST' ||
    error.status === 'FORBIDDEN'
  );
}

export interface PasswordSignInInput {
  email: string;
  password: string;
  next?: string | null;
  headers: Headers;
  now?: Date;
}

export async function signInWithPassword(
  input: PasswordSignInInput,
): Promise<ActionResult<{ next: string }>> {
  const emailCheck = normalizeEmailField(input.email);
  if (!emailCheck.ok) {
    return actionFail('VALIDATION', { email: emailCheck.message });
  }
  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length === 0) {
    return actionFail('VALIDATION', { password: copy.passwordAuth.passwordRequired });
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return actionFail('VALIDATION', { password: copy.passwordAuth.invalidCredentials });
  }

  const next = safeNext(input.next, getEnv().APP_URL);

  let limit;
  try {
    limit = await consumePasswordSignInRateLimits({
      email: emailCheck.email,
      headers: input.headers,
      now: input.now,
    });
  } catch (error) {
    logFailure('password-signin-rate-limit', error);
    return actionFail('INTERNAL');
  }
  if (!limit.allowed) {
    return actionFail('RATE_LIMITED');
  }

  try {
    const result = await auth.api.signInEmail({
      body: {
        email: emailCheck.email,
        password,
        rememberMe: true,
      },
      headers: input.headers,
    });
    if (!result?.user) {
      return actionFail('VALIDATION', { form: copy.passwordAuth.invalidCredentials });
    }
    return actionOk({ next });
  } catch (error) {
    if (isInvalidCredentialError(error)) {
      return actionFail('VALIDATION', { form: copy.passwordAuth.invalidCredentials });
    }
    logFailure('password-signin', error);
    return actionFail('INTERNAL');
  }
}

export interface PasswordSignUpInput {
  name: string;
  email: string;
  password: string;
  next?: string | null;
  headers: Headers;
  now?: Date;
}

export async function signUpWithPassword(
  input: PasswordSignUpInput,
): Promise<ActionResult<{ next: string }>> {
  const emailCheck = normalizeEmailField(input.email);
  if (!emailCheck.ok) {
    return actionFail('VALIDATION', { email: emailCheck.message });
  }
  const passwordCheck = validateNewPassword(input.password);
  if (!passwordCheck.ok) {
    return actionFail('VALIDATION', { password: passwordCheck.message });
  }
  const rawName = typeof input.name === 'string' ? input.name.trim() : '';
  if (rawName.length > NAME_MAX_LENGTH) {
    return actionFail('VALIDATION', { name: copy.settings.nameInvalid });
  }
  const name = rawName.length > 0 ? rawName : fallbackNameFromEmail(emailCheck.email);
  const next = safeNext(input.next, getEnv().APP_URL);

  let limit;
  try {
    limit = await consumePasswordSignUpRateLimit({
      headers: input.headers,
      now: input.now,
    });
  } catch (error) {
    logFailure('password-signup-rate-limit', error);
    return actionFail('INTERNAL');
  }
  if (!limit.allowed) {
    return actionFail('RATE_LIMITED');
  }

  try {
    const result = await auth.api.signUpEmail({
      body: {
        email: emailCheck.email,
        password: passwordCheck.password,
        name,
      },
      headers: input.headers,
    });
    if (!result?.user) {
      return actionFail('VALIDATION', { form: copy.passwordAuth.signUpFailed });
    }
    return actionOk({ next });
  } catch (error) {
    if (error instanceof APIError) {
      const code = typeof error.body?.code === 'string' ? error.body.code : '';
      if (
        error.status === 'UNPROCESSABLE_ENTITY' ||
        code.includes('USER_ALREADY_EXISTS')
      ) {
        return actionFail('VALIDATION', { email: copy.passwordAuth.emailTaken });
      }
      if (error.status === 'BAD_REQUEST') {
        return actionFail('VALIDATION', { password: copy.passwordAuth.signUpFailed });
      }
    }
    logFailure('password-signup', error);
    return actionFail('INTERNAL');
  }
}

export async function accountHasPassword(ownerId: string): Promise<boolean> {
  try {
    // Credential accounts created via magic link may exist without a password,
    // so read the column explicitly to choose between changePassword and setPassword.
    const rows = await db
      .select({ password: account.password })
      .from(account)
      .where(and(eq(account.userId, ownerId), eq(account.providerId, 'credential')))
      .limit(5);
    return rows.some((row) => typeof row.password === 'string' && row.password.length > 0);
  } catch (error) {
    logFailure('password-status', error);
    return false;
  }
}

export interface AccountPasswordInput {
  currentPassword?: string;
  newPassword: string;
  email: string;
  headers: Headers;
  now?: Date;
}

export async function updateAccountPassword(
  ownerId: string,
  input: AccountPasswordInput,
): Promise<ActionResult<{ hasPassword: boolean }>> {
  const passwordCheck = validateNewPassword(input.newPassword);
  if (!passwordCheck.ok) {
    return actionFail('VALIDATION', { newPassword: passwordCheck.message });
  }

  let limit;
  try {
    limit = await consumePasswordManageRateLimit({ email: input.email, now: input.now });
  } catch (error) {
    logFailure('password-manage-rate-limit', error);
    return actionFail('INTERNAL');
  }
  if (!limit.allowed) {
    return actionFail('RATE_LIMITED');
  }

  const hasPassword = await accountHasPassword(ownerId);
  try {
    if (hasPassword) {
      const currentPassword = typeof input.currentPassword === 'string' ? input.currentPassword : '';
      if (currentPassword.length === 0) {
        return actionFail('VALIDATION', { currentPassword: copy.settings.passwordCurrentRequired });
      }
      await auth.api.changePassword({
        body: {
          currentPassword,
          newPassword: passwordCheck.password,
          revokeOtherSessions: false,
        },
        headers: input.headers,
      });
    } else {
      await auth.api.setPassword({
        body: { newPassword: passwordCheck.password },
        headers: input.headers,
      });
    }
    return actionOk({ hasPassword: true });
  } catch (error) {
    if (error instanceof APIError) {
      const code = typeof error.body?.code === 'string' ? error.body.code : '';
      if (code.includes('INVALID_PASSWORD') || error.status === 'BAD_REQUEST' || error.status === 'UNAUTHORIZED') {
        return actionFail('VALIDATION', { currentPassword: copy.settings.wrongCurrentPassword });
      }
      if (error.status === 'UNPROCESSABLE_ENTITY') {
        return actionFail('VALIDATION', { newPassword: copy.settings.passwordTooShort });
      }
    }
    logFailure('password-manage', error);
    return actionFail('INTERNAL');
  }
}
