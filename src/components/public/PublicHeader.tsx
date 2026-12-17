import { copy } from '@/lib/copy';
import { Link } from '@/components/ui/Link';
import styles from './public.module.css';

export interface PublicHeaderProps {
  authenticated?: boolean;
}

export function PublicHeader({ authenticated = false }: PublicHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" variant="wordmark">
          {copy.brand.name}
        </Link>
        <nav aria-label={copy.navigation.mainLabel} className={styles.nav}>
          <Link href="/templates" variant="subtle">
            {copy.navigation.templates}
          </Link>
          <Link href={authenticated ? '/studio' : '/login'} variant="subtle">
            {authenticated ? copy.navigation.studio : copy.navigation.login}
          </Link>
          <Link href="/studio/new" variant="cta">
            {copy.navigation.startCreating}
          </Link>
        </nav>
      </div>
    </header>
  );
}
