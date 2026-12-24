'use client';

import NextLink from 'next/link';
import '@fontsource/gloock/latin-400.css';
import '@fontsource/geist-sans/latin-400.css';
import '@fontsource/geist-sans/latin-500.css';
import '@fontsource/geist-sans/latin-600.css';
import '@fontsource/geist-mono/latin-400.css';
import '@fontsource/geist-mono/latin-500.css';
import '@/styles/tokens.css';
import '@/styles/base.css';
import { copy, interpolate } from '@/lib/copy';
import styles from './error.module.css';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const reference = error.digest
    ? interpolate(copy.errors.boundary.reference, { id: error.digest })
    : copy.errors.boundary.noReference;

  return (
    <html lang="id" data-theme="light">
      <body>
        <div className={styles.shell} data-error-boundary="global">
          <main id="main-content" className={styles.panel}>
            <NextLink href="/" prefetch={false} className={styles.wordmark}>
              {copy.brand.name}
            </NextLink>
            <h1 className={styles.title}>{copy.errors.boundary.title}</h1>
            <p className={styles.body}>{copy.errors.boundary.body}</p>
            <p className={styles.reference}>
              <code>{reference}</code>
            </p>
            <div className={styles.actions}>
              <button type="button" className={styles.retryButton} onClick={reset}>
                {copy.errors.boundary.retry}
              </button>
              <NextLink href="/" prefetch={false} className={styles.homeLink}>
                {copy.errors.boundary.home}
              </NextLink>
            </div>
          </main>
        </div>
      </body>
    </html>
  );
}
