import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '../auth';
import { DEFAULT_STUDIO_THEME, parseStudioTheme, type StudioTheme } from '../theme';

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  studioTheme: StudioTheme;
}

export const getCurrentSession = cache(async () => {
  const requestHeaders = await headers();
  return auth.api.getSession({ headers: requestHeaders });
});

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getCurrentSession();
  if (!session) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    studioTheme:
      (typeof session.user.studioTheme === 'string'
        ? parseStudioTheme(session.user.studioTheme)
        : null) ?? DEFAULT_STUDIO_THEME,
  };
}

export async function requireUserForPage(nextPath: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}

export async function getRequestRelativePath(): Promise<string> {
  const requestHeaders = await headers();
  const pathname = requestHeaders.get('x-pathname');
  return pathname && pathname.startsWith('/') ? pathname : '/studio';
}
