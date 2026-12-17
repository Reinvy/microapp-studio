import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { StudioHeader } from '@/components/studio/StudioHeader';
import { ToastProvider } from '@/components/ui/Toast.client';
import { copy } from '@/lib/copy';
import { loadStudioThemePreference } from '@/modules/accounts/server/accounts';
import { getCurrentUser, getRequestRelativePath } from '@/modules/accounts/server/session';
import { parseStudioTheme, STUDIO_THEME_COOKIE } from '@/modules/accounts/theme';
import type { StudioTheme } from '@/modules/accounts/theme';
import styles from './layout.module.css';

export const dynamic = 'force-dynamic';

export default async function StudioLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    const relativePath = await getRequestRelativePath();
    redirect(`/login?next=${encodeURIComponent(relativePath)}`);
  }

  const cookieStore = await cookies();
  const cookieTheme = parseStudioTheme(cookieStore.get(STUDIO_THEME_COOKIE)?.value);
  const theme: StudioTheme = cookieTheme ?? (await loadStudioThemePreference(user.id));

  return (
    <div data-theme={theme} className={styles.shell}>
      <a href="#studio-main" className={styles.skipLink}>
        {copy.studioNav.skipToContent}
      </a>
      <StudioHeader />
      <main id="studio-main" className={styles.main}>
        <ToastProvider>{children}</ToastProvider>
      </main>
    </div>
  );
}
