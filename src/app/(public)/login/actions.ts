'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ActionResult } from '@/lib/errors';
import { requestMagicLink } from '@/modules/accounts/server/login';
import {
  signInWithPassword,
  signUpWithPassword,
} from '@/modules/accounts/server/password';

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

export async function signInAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const email = formData.get('email');
  const password = formData.get('password');
  const next = formData.get('next');
  const requestHeaders = await headers();
  const result = await signInWithPassword({
    email: typeof email === 'string' ? email : '',
    password: typeof password === 'string' ? password : '',
    next: typeof next === 'string' ? next : null,
    headers: requestHeaders,
  });
  if (!result.ok) return result;
  redirect(result.data.next);
}

export async function signUpAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const name = formData.get('name');
  const email = formData.get('email');
  const password = formData.get('password');
  const next = formData.get('next');
  const requestHeaders = await headers();
  const result = await signUpWithPassword({
    name: typeof name === 'string' ? name : '',
    email: typeof email === 'string' ? email : '',
    password: typeof password === 'string' ? password : '',
    next: typeof next === 'string' ? next : null,
    headers: requestHeaders,
  });
  if (!result.ok) return result;
  redirect(result.data.next);
}
