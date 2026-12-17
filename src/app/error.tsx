'use client';

import { Button } from '@/components/ui/Button';
import { Link } from '@/components/ui/Link';
import { copy, interpolate } from '@/lib/copy';
import styles from './error.module.css';

interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary({ error, reset }: ErrorBoundaryProps) {
  const reference = error.digest
    ? interpolate(copy.errors.boundary.reference, { id: error.digest })
    : copy.errors.boundary.noReference;

  return (
    <div data-theme="lacquer" className={styles.shell} data-error-boundary="true">
      <main id="main-content" className={styles.panel}>
        <Link href="/" variant="wordmark" className={styles.wordmark}>
          {copy.brand.name}
        </Link>
        <h1 className={styles.title}>{copy.errors.boundary.title}</h1>
        <p className={styles.body}>{copy.errors.boundary.body}</p>
        <p className={styles.reference}>
          <code>{reference}</code>
        </p>
        <div className={styles.actions}>
          <Button type="button" onClick={reset}>
            {copy.errors.boundary.retry}
          </Button>
          <Link href="/" variant="ctaSecondary">
            {copy.errors.boundary.home}
          </Link>
        </div>
      </main>
    </div>
  );
}
