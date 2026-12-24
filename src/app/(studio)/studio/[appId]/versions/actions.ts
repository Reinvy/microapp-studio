'use server';

import { actionFail, type ActionResult } from '@/lib/errors';
import { getCurrentUser } from '@/modules/accounts/server/session';
import { restoreVersion, unpublishApp } from '@/modules/apps/server/publish';

export async function restoreVersionAction(
  formData: FormData,
): Promise<ActionResult<{ draftRevision: number; version: number }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const appId = formData.get('appId');
  const versionId = formData.get('versionId');
  return restoreVersion(
    user.id,
    typeof appId === 'string' ? appId : '',
    typeof versionId === 'string' ? versionId : '',
  );
}

export async function unpublishAppAction(
  formData: FormData,
): Promise<ActionResult<{ status: 'draft' }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const appId = formData.get('appId');
  return unpublishApp(user.id, typeof appId === 'string' ? appId : '');
}
