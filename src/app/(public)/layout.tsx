import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { PublicFooter } from '@/components/public/PublicFooter';
import { PublicHeader } from '@/components/public/PublicHeader';
import { PUBLIC_THEME_COOKIE, parsePublicThemeCookie } from '@/components/public/theme-action';
import { copy } from '@/lib/copy';
import { getCurrentUser } from '@/modules/accounts/server/session';
import styles from './layout.module.css';

export const dynamic = 'force-dynamic';

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const cookieStore = await cookies();
  const publicTheme = parsePublicThemeCookie(cookieStore.get(PUBLIC_THEME_COOKIE)?.value);

  return (
    <div data-theme={publicTheme} data-public-shell="" className={styles.shell}>
      <a href="#main-content" className={styles.skipLink}>
        {copy.brand.skipToContent}
      </a>
      <PublicHeader authenticated={Boolean(user)} theme={publicTheme} />
      <main id="main-content" className={styles.main}>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
