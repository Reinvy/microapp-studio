'use server';

import { cookies, headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { actionFail, type ActionResult } from '@/lib/errors';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { auth } from '@/modules/accounts/auth';
import { deleteAccount, setStudioThemePreference, updateAccountProfile } from '@/modules/accounts/server/accounts';
import { updateAccountPassword } from '@/modules/accounts/server/password';
import { getCurrentUser } from '@/modules/accounts/server/session';
import { STUDIO_THEME_COOKIE, type StudioTheme } from '@/modules/accounts/theme';

export async function updateProfileAction(
  _previous: ActionResult<{ name: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ name: string }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const rawName = formData.get('name');
  return updateAccountProfile(user.id, typeof rawName === 'string' ? rawName : '');
}

export async function setStudioThemeAction(
  _previous: ActionResult<{ theme: StudioTheme }> | null,
  formData: FormData,
): Promise<ActionResult<{ theme: StudioTheme }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const rawTheme = formData.get('theme');
  const result = await setStudioThemePreference(
    user.id,
    typeof rawTheme === 'string' ? rawTheme : '',
  );
  if (!result.ok) return result;

  const cookieStore = await cookies();
  cookieStore.delete({ name: STUDIO_THEME_COOKIE, path: '/' });
  revalidatePath('/', 'layout');
  revalidatePath('/settings');
  return result;
}

export async function setPasswordAction(
  _previous: ActionResult<{ hasPassword: boolean }> | null,
  formData: FormData,
): Promise<ActionResult<{ hasPassword: boolean }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const currentPassword = formData.get('currentPassword');
  const newPassword = formData.get('newPassword');
  return updateAccountPassword(user.id, {
    currentPassword: typeof currentPassword === 'string' ? currentPassword : '',
    newPassword: typeof newPassword === 'string' ? newPassword : '',
    email: user.email,
    headers: await headers(),
  });
}

export async function signOutAction(): Promise<void> {
  await getCurrentUser();
  const requestHeaders = await headers();
  await auth.api.signOut({ headers: requestHeaders });
  const cookieStore = await cookies();
  cookieStore.delete({ name: STUDIO_THEME_COOKIE, path: '/' });
  redirect('/login');
}

export async function deleteAccountAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const rawEmail = formData.get('confirmEmail');
  const result = await deleteAccount(user.id, typeof rawEmail === 'string' ? rawEmail : '');
  if (!result.ok) return result;

  try {
    await auth.api.signOut({ headers: await headers() });
  } catch (error) {
    getLogger().error(
      { err: sanitizeError(error), route: '/settings' },
      'sign out after account deletion failed',
    );
  }
  const cookieStore = await cookies();
  cookieStore.delete({ name: STUDIO_THEME_COOKIE, path: '/' });
  redirect('/');
}
