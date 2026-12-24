'use server';

import { headers } from 'next/headers';
import { logRequest, requestMetaFromHeaders } from '@/lib/logger';
import type { PublicFormState } from '@/modules/records/fields';
import { submitPublicForm } from '@/modules/records/server/submissions';

export async function submitPublicFormAction(
  _previous: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  const requestHeaders = await headers();
  const startedAt = Date.now();
  const meta = requestMetaFromHeaders(requestHeaders, startedAt);
  const result = await submitPublicForm({ headers: requestHeaders, formData });
  logRequest({
    requestId: meta.requestId,
    route: requestHeaders.get('x-pathname') ?? '/a',
    method: 'POST',
    status: 200,
    durationMs: Date.now() - startedAt,
    event: 'public-submit',
  });
  return result;
}
