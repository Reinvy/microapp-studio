import { copy } from '@/lib/copy';
import { Link } from '@/components/ui/Link';
import styles from './StudioHeader.module.css';

export function StudioHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/studio" variant="wordmark">
          {copy.brand.name}
        </Link>
        <nav aria-label={copy.studioNav.label} className={styles.nav}>
          <Link href="/studio" variant="subtle">
            {copy.studioNav.home}
          </Link>
          <Link href="/settings" variant="subtle">
            {copy.studioNav.settings}
          </Link>
        </nav>
      </div>
    </header>
  );
}
