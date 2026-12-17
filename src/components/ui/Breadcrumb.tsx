import { copy } from '@/lib/copy';
import { cx } from './cx';
import { ChevronRightIcon } from './icons';
import { Link } from './Link';
import styles from './ui.module.css';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface BreadcrumbProps {
  items: readonly BreadcrumbItem[];
  className?: string;
}

export function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav aria-label={copy.primitives.breadcrumbLabel} className={cx(styles.breadcrumb, className)}>
      <ol className={styles.breadcrumbList}>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className={styles.breadcrumbItem}>
              {isLast || !item.href ? (
                <span aria-current={isLast ? 'page' : undefined} className={styles.breadcrumbCurrent}>
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} variant="subtle" className={styles.breadcrumbLink}>
                  {item.label}
                </Link>
              )}
              {!isLast ? <ChevronRightIcon className={styles.breadcrumbSeparator} /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
