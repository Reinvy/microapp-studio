'use server';

import { headers } from 'next/headers';
import type { ActionResult } from '@/lib/errors';
import { requestMagicLink } from '@/modules/accounts/server/login';

export async function loginAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const email = formData.get('email');
  const next = formData.get('next');
  const requestHeaders = await headers();
  return requestMagicLink({
    email: typeof email === 'string' ? email : '',
    next: typeof next === 'string' ? next : null,
    headers: requestHeaders,
  });
}
