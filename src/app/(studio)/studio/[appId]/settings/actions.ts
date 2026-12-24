'use server';

import { redirect } from 'next/navigation';
import { actionFail, type ActionResult } from '@/lib/errors';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { getCurrentUser } from '@/modules/accounts/server/session';
import type { AppTheme } from '@/modules/accounts/theme';
import { deleteApp, renameApp, setAppTheme } from '@/modules/apps/server/apps';

export async function renameAppAction(
  _previous: ActionResult<{ id: string; name: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string; name: string }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const rawAppId = formData.get('appId');
  const rawName = formData.get('name');
  return renameApp(
    user.id,
    typeof rawAppId === 'string' ? rawAppId : '',
    typeof rawName === 'string' ? rawName : '',
  );
}

export async function setAppThemeAction(
  _previous: ActionResult<{ theme: AppTheme; draftRevision: number; document: AppDocumentV2 }> | null,
  formData: FormData,
): Promise<ActionResult<{ theme: AppTheme; draftRevision: number; document: AppDocumentV2 }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const rawAppId = formData.get('appId');
  const rawTheme = formData.get('theme');
  const rawExpectedRevision = formData.get('expectedRevision');
  const expectedRevision =
    typeof rawExpectedRevision === 'string' && rawExpectedRevision.trim().length > 0
      ? Number(rawExpectedRevision)
      : undefined;
  return setAppTheme(
    user.id,
    typeof rawAppId === 'string' ? rawAppId : '',
    typeof rawTheme === 'string' ? rawTheme : '',
    expectedRevision !== undefined && Number.isInteger(expectedRevision) && expectedRevision >= 1
      ? expectedRevision
      : undefined,
  );
}

export async function deleteAppAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const rawAppId = formData.get('appId');
  const rawName = formData.get('confirmName');
  const result = await deleteApp(
    user.id,
    typeof rawAppId === 'string' ? rawAppId : '',
    typeof rawName === 'string' ? rawName : '',
  );
  if (!result.ok) return result;
  redirect('/studio');
}
