import { connection } from 'next/server';
import { PublicFooter } from '@/components/public/PublicFooter';
import { PublicHeader } from '@/components/public/PublicHeader';
import { Link } from '@/components/ui/Link';
import { copy } from '@/lib/copy';
import styles from './error.module.css';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function NotFound() {
  await connection();

  return (
    <div data-theme="light" data-public-shell="" className={styles.notFoundShell}>
      <a href="#main-content" className={styles.skipLink}>
        {copy.brand.skipToContent}
      </a>
      <PublicHeader />
      <main id="main-content" className={styles.notFoundMain}>
        <div className={styles.panel}>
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
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
