'use server';

import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { copy } from '@/lib/copy';
import { getCurrentUser } from '@/modules/accounts/server/session';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { loadDraft, renameApp, saveDraft } from '@/modules/apps/server/apps';
import { publishApp } from '@/modules/apps/server/publish';

export async function saveDraftAction(
  formData: FormData,
): Promise<ActionResult<{ draftRevision: number }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');

  const appId = formData.get('appId');
  const documentRaw = formData.get('document');
  const expectedRevisionRaw = formData.get('expectedRevision');
  const nameRaw = formData.get('name');

  let document: unknown;
  try {
    document = JSON.parse(typeof documentRaw === 'string' ? documentRaw : '');
  } catch {
    return actionFail('VALIDATION', { document: copy.validation.document.invalid });
  }
  const expectedRevision =
    typeof expectedRevisionRaw === 'string' && expectedRevisionRaw.length > 0
      ? Number(expectedRevisionRaw)
      : Number.NaN;

  const result = await saveDraft(user.id, typeof appId === 'string' ? appId : '', {
    document,
    expectedRevision,
    ...(typeof nameRaw === 'string' && nameRaw.trim().length > 0 ? { name: nameRaw } : {}),
  });
  if (!result.ok) return result;
  return actionOk({ draftRevision: result.data.draftRevision });
}

export async function renameHeaderAction(
  formData: FormData,
): Promise<ActionResult<{ name: string }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');

  const appId = formData.get('appId');
  const name = formData.get('name');
  const result = await renameApp(
    user.id,
    typeof appId === 'string' ? appId : '',
    typeof name === 'string' ? name : '',
  );
  if (!result.ok) return result;
  return actionOk({ name: result.data.name });
}

export async function publishAppAction(
  formData: FormData,
): Promise<ActionResult<{ slug: string; version: number; publicPath: string }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');

  const appId = formData.get('appId');
  const slugRaw = formData.get('slug');
  const slug = typeof slugRaw === 'string' && slugRaw.trim().length > 0 ? slugRaw : null;
  const expectedRevisionRaw = formData.get('expectedRevision');
  const expectedRevision =
    typeof expectedRevisionRaw === 'string' && expectedRevisionRaw.trim().length > 0
      ? Number(expectedRevisionRaw)
      : Number.NaN;

  const result = await publishApp(user.id, typeof appId === 'string' ? appId : '', {
    slug,
    ...(Number.isInteger(expectedRevision) && expectedRevision >= 1
      ? { expectedRevision }
      : {}),
  });
  if (!result.ok) return actionFail(result.code, result.fieldErrors, result.issues);
  return actionOk({
    slug: result.data.slug,
    version: result.data.version,
    publicPath: `/a/${result.data.slug}`,
  });
}

export interface ReloadedDraftActionData {
  name: string;
  document: AppDocumentV2;
  draftRevision: number;
  slug: string | null;
  status: 'draft' | 'published';
}

export async function reloadDraftAction(
  formData: FormData,
): Promise<ActionResult<ReloadedDraftActionData>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');

  const appId = formData.get('appId');
  const result = await loadDraft(user.id, typeof appId === 'string' ? appId : '');
  if (!result.ok) return result;
  return actionOk({
    name: result.data.name,
    document: result.data.document,
    draftRevision: result.data.draftRevision,
    slug: result.data.slug,
    status: result.data.status,
  });
}
