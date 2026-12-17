import { Link } from '@/components/ui/Link';
import { copy } from '@/lib/copy';
import styles from './error.module.css';

export default function NotFound() {
  return (
    <div data-theme="lacquer" className={styles.shell}>
      <main id="main-content" className={styles.panel}>
        <Link href="/" variant="wordmark" className={styles.wordmark}>
          {copy.brand.name}
        </Link>
        <p className={styles.code}>{copy.errors.notFound.code}</p>
        <h1 className={styles.title}>{copy.errors.notFound.title}</h1>
        <p className={styles.body}>{copy.errors.notFound.body}</p>
        <div className={styles.actions}>
          <Link href="/" variant="cta">
            {copy.errors.notFound.home}
          </Link>
          <Link href="/templates" variant="ctaSecondary">
            {copy.errors.notFound.templates}
          </Link>
        </div>
      </main>
    </div>
  );
}
