import { copy, interpolate } from '@/lib/copy';
import { Link } from '@/components/ui/Link';
import styles from './public.module.css';

export function PublicFooter() {
  const year = new Date().getUTCFullYear();
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerBrand}>
          <p className={styles.footerWordmark}>{copy.brand.name}</p>
          <p className={styles.footerDescription}>{copy.footer.description}</p>
        </div>
        <nav aria-label={copy.navigation.footerLabel} className={styles.footerNav}>
          <div className={styles.footerGroup}>
            <p className={styles.footerGroupTitle}>{copy.footer.explore}</p>
            <Link href="/templates" variant="subtle">
              {copy.navigation.templates}
            </Link>
          </div>
          <div className={styles.footerGroup}>
            <p className={styles.footerGroupTitle}>{copy.footer.legal}</p>
            <Link href="/privacy" variant="subtle">
              {copy.footer.privacy}
            </Link>
            <Link href="/terms" variant="subtle">
              {copy.footer.terms}
            </Link>
          </div>
        </nav>
      </div>
      <div className={styles.footerBottom}>
        <Link href="/" variant="subtle">
          {copy.footer.attribution}
        </Link>
        <p>{interpolate(copy.footer.copyright, { year })}</p>
      </div>
    </footer>
  );
}
