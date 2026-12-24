'use server';

import { cookies } from 'next/headers';
import { PUBLIC_THEME_COOKIE } from '@/components/public/theme-action';

export async function setPublicThemeAction(formData: FormData): Promise<{ ok: true }> {
  const raw = formData.get('theme');
  const theme = raw === 'dark' ? 'dark' : 'light';
  const cookieStore = await cookies();
  cookieStore.set(PUBLIC_THEME_COOKIE, theme, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return { ok: true };
}
