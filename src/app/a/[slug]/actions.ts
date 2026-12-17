'use server';

import { headers } from 'next/headers';
import type { PublicFormState } from '@/modules/records/fields';
import { submitPublicForm } from '@/modules/records/server/submissions';

export async function submitPublicFormAction(
  _previous: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  const requestHeaders = await headers();
  return submitPublicForm({ headers: requestHeaders, formData });
}
