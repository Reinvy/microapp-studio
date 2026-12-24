import { copy } from '@/lib/copy';
import { Link } from '@/components/ui/Link';
import { ThemeToggle } from './ThemeToggle.client';
import type { PublicTheme } from './theme-action';
import styles from './public.module.css';

export interface PublicHeaderProps {
  authenticated?: boolean;
  theme?: PublicTheme;
}

export function PublicHeader({ authenticated = false, theme = 'light' }: PublicHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" variant="wordmark" className={styles.brandLink}>
          <span className={styles.brandMark} aria-hidden="true">
            <span className={styles.brandMarkInner} />
          </span>
          {copy.brand.name}
        </Link>
        <div className={styles.headerRight}>
          <nav aria-label={copy.navigation.mainLabel} className={styles.nav}>
            <Link href="/templates" variant="subtle" className={styles.navLink}>
              {copy.navigation.templates}
            </Link>
            <Link
              href={authenticated ? '/studio' : '/login'}
              variant="subtle"
              className={styles.navLink}
            >
              {authenticated ? copy.navigation.studio : copy.navigation.login}
            </Link>
            <Link href="/studio/new" variant="cta" className={styles.navCta}>
              {copy.navigation.startCreating}
            </Link>
          </nav>
          <div className={styles.headerTools}>
            <ThemeToggle initialTheme={theme} />
          </div>
        </div>
      </div>
    </header>
  );
}
