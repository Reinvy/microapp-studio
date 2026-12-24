'use server';

import { actionFail, type ActionResult } from '@/lib/errors';
import { getCurrentUser } from '@/modules/accounts/server/session';
import { FORM_FIELD_PREFIX } from '@/modules/records/fields';
import {
  createManualRecord,
  deleteManualRecord,
  updateManualRecord,
} from '@/modules/records/server/data';

function extractFieldValues(formData: FormData): Record<string, string> {
  const raw: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (name.startsWith(FORM_FIELD_PREFIX) && typeof value === 'string') {
      raw[name.slice(FORM_FIELD_PREFIX.length)] = value;
    }
  }
  return raw;
}

function stringValue(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value : '';
}

export async function createRecordAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const appId = stringValue(formData.get('appId'));
  const collectionKey = stringValue(formData.get('collectionKey'));
  return createManualRecord(user.id, appId, collectionKey, extractFieldValues(formData));
}

export async function updateRecordAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const appId = stringValue(formData.get('appId'));
  const recordId = stringValue(formData.get('recordId'));
  const collectionKey = stringValue(formData.get('collectionKey'));
  return updateManualRecord(
    user.id,
    appId,
    recordId,
    collectionKey,
    extractFieldValues(formData),
  );
}

export async function deleteRecordAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');
  const appId = stringValue(formData.get('appId'));
  const recordId = stringValue(formData.get('recordId'));
  const collectionKey = stringValue(formData.get('collectionKey'));
  return deleteManualRecord(
    user.id,
    appId,
    recordId,
    collectionKey.length > 0 ? collectionKey : undefined,
  );
}
