import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { user } from '@/db/schema';
import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { copy } from '@/lib/copy';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { DEFAULT_STUDIO_THEME, STUDIO_THEMES, parseStudioTheme, type StudioTheme } from '../theme';

function logUnexpected(action: string, error: unknown): void {
  getLogger().error({ err: sanitizeError(error), action }, 'account service failed');
}

export async function updateAccountProfile(
  ownerId: string,
  rawName: string,
): Promise<ActionResult<{ name: string }>> {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (name.length > 80) {
    return actionFail('VALIDATION', { name: copy.settings.nameInvalid });
  }
  try {
    const rows = await db
      .update(user)
      .set({ name, updatedAt: new Date() })
      .where(eq(user.id, ownerId))
      .returning({ id: user.id });
    if (rows.length === 0) return actionFail('NOT_FOUND');
    return actionOk({ name });
  } catch (error) {
    logUnexpected('update-profile', error);
    return actionFail('INTERNAL');
  }
}

export async function setStudioThemePreference(
  ownerId: string,
  rawTheme: string,
): Promise<ActionResult<{ theme: StudioTheme }>> {
  const theme =
    typeof rawTheme === 'string' && (STUDIO_THEMES as readonly string[]).includes(rawTheme)
      ? parseStudioTheme(rawTheme)
      : null;
  if (!theme) {
    return actionFail('VALIDATION', { theme: copy.validation.document.invalidValue });
  }
  try {
    const rows = await db
      .update(user)
      .set({ studioTheme: theme, updatedAt: new Date() })
      .where(eq(user.id, ownerId))
      .returning({ id: user.id });
    if (rows.length === 0) return actionFail('NOT_FOUND');
    return actionOk({ theme });
  } catch (error) {
    logUnexpected('set-studio-theme', error);
    return actionFail('INTERNAL');
  }
}

export async function loadStudioThemePreference(ownerId: string): Promise<StudioTheme> {
  try {
    const rows = await db
      .select({ studioTheme: user.studioTheme })
      .from(user)
      .where(eq(user.id, ownerId))
      .limit(1);
    const row = rows[0];
    return row ? (parseStudioTheme(row.studioTheme) ?? DEFAULT_STUDIO_THEME) : DEFAULT_STUDIO_THEME;
  } catch (error) {
    logUnexpected('load-studio-theme', error);
    return DEFAULT_STUDIO_THEME;
  }
}

export async function deleteAccount(
  ownerId: string,
  typedEmail: string,
): Promise<ActionResult<null>> {
  try {
    const rows = await db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, ownerId))
      .limit(1);
    const row = rows[0];
    if (!row) return actionFail('NOT_FOUND');
    const expected = row.email.trim().toLowerCase();
    const provided = typeof typedEmail === 'string' ? typedEmail.trim().toLowerCase() : '';
    if (expected !== provided) {
      return actionFail('VALIDATION', { confirmEmail: copy.settings.emailMismatch });
    }
    await db.transaction(async (tx) => {
      await tx.delete(user).where(eq(user.id, ownerId));
    });
    return actionOk(null);
  } catch (error) {
    logUnexpected('delete-account', error);
    return actionFail('INTERNAL');
  }
}
