'use client';

import { usePathname } from 'next/navigation';
import { Link } from '@/components/ui/Link';
import { SettingsIcon } from '@/components/ui/icons';
import { copy } from '@/lib/copy';
import styles from './StudioHeader.module.css';

const APP_ROUTE_PATTERN = /^\/studio\/([0-9a-fA-F-]{36})(?:\/([^/?#]+))?/;

export function StudioHeader() {
  const pathname = usePathname();
  const appMatch = APP_ROUTE_PATTERN.exec(pathname);
  const appId = appMatch?.[1];
  const section = appMatch?.[2] ?? '';
  const isDashboard = pathname === '/studio' || pathname === '/studio/new';
  const isAccountSettings = pathname === '/settings' || pathname.startsWith('/settings/');

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/studio" variant="wordmark" className={styles.wordmark}>
          <span className={styles.brandMark} aria-hidden="true">
            <span className={styles.brandMarkInner} />
          </span>
          {copy.brand.name}
        </Link>

        <div className={styles.navCluster}>
          <nav aria-label={copy.studioNav.label} className={styles.nav}>
            <Link
              href="/studio"
              variant="subtle"
              aria-current={isDashboard ? 'page' : undefined}
              className={styles.navLink}
            >
              {copy.studioNav.home}
            </Link>

            {appId ? (
              <div role="group" aria-label={copy.studioNavExtra.appNavLabel} className={styles.appNav}>
                <Link
                  href={`/studio/${appId}`}
                  variant="subtle"
                  className={styles.navLink}
                >
                  {copy.studio.openEditor}
                </Link>
                <Link
                  href={`/studio/${appId}/data`}
                  variant="subtle"
                  aria-current={section === 'data' ? 'page' : undefined}
                  className={styles.navLink}
                >
                  {copy.studioNavExtra.dataShort}
                </Link>
                <Link
                  href={`/studio/${appId}/versions`}
                  variant="subtle"
                  aria-current={section === 'versions' ? 'page' : undefined}
                  className={styles.navLink}
                >
                  {copy.studioNavExtra.versionsShort}
                </Link>
                <Link
                  href={`/studio/${appId}/settings`}
                  variant="subtle"
                  aria-current={section === 'settings' ? 'page' : undefined}
                  className={styles.navLink}
                >
                  {copy.appSettings.title}
                </Link>
              </div>
            ) : null}
          </nav>

          <Link
            href="/settings"
            variant="subtle"
            aria-current={isAccountSettings ? 'page' : undefined}
            className={styles.accountLink}
          >
            <SettingsIcon size={16} aria-hidden="true" />
            <span>{copy.settings.title}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
