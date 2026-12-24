import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { StudioChrome } from '@/components/studio/StudioChrome.client';
import { ToastProvider } from '@/components/ui/Toast.client';
import { loadStudioThemePreference } from '@/modules/accounts/server/accounts';
import { getCurrentUser, getRequestRelativePath } from '@/modules/accounts/server/session';

export const dynamic = 'force-dynamic';

type ResolvedStudioTheme = 'light' | 'dark' | 'system';

function resolveStudioTheme(value: string): ResolvedStudioTheme {
  if (value === 'dark' || value === 'system') return value;
  return 'light';
}

export default async function StudioLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    const relativePath = await getRequestRelativePath();
    redirect(`/login?next=${encodeURIComponent(relativePath)}`);
  }

  const preference: string = await loadStudioThemePreference(user.id);
  const theme = resolveStudioTheme(preference);

  return (
    <StudioChrome theme={theme}>
      <ToastProvider>{children}</ToastProvider>
    </StudioChrome>
  );
}
