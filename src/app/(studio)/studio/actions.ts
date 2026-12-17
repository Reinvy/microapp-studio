'use server';

import { redirect } from 'next/navigation';
import { actionFail, type ActionResult } from '@/lib/errors';
import { getCurrentUser } from '@/modules/accounts/server/session';
import { createApp } from '@/modules/apps/server/apps';

export async function createAppAction(
  _previous: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return actionFail('UNAUTHENTICATED');

  const rawTemplate = formData.get('template');
  const templateSlug =
    typeof rawTemplate === 'string' && rawTemplate.length > 0 ? rawTemplate : null;
  const result = await createApp(user.id, templateSlug);
  if (!result.ok) return result;
  redirect(`/studio/${result.data.id}`);
}
