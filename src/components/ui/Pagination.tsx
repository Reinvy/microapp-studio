import { copy, interpolate } from '@/lib/copy';
import { cx } from './cx';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { Link } from './Link';
import styles from './ui.module.css';

export interface PaginationProps {
  page: number;
  totalPages: number;
  previousHref?: string | null;
  nextHref?: string | null;
  className?: string;
}

export function Pagination({ page, totalPages, previousHref, nextHref, className }: PaginationProps) {
  const safeTotal = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotal);
  return (
    <nav aria-label={copy.primitives.paginationLabel} className={cx(styles.pagination, className)}>
      {previousHref ? (
        <Link href={previousHref} variant="subtle" className={styles.paginationButton}>
          <ChevronLeftIcon />
          <span>{copy.primitives.previousPage}</span>
        </Link>
      ) : (
        <span className={cx(styles.paginationButton, styles.paginationDisabled)} aria-disabled="true">
          <ChevronLeftIcon />
          <span>{copy.primitives.previousPage}</span>
        </span>
      )}
      <span className={styles.paginationSummary}>
        {interpolate(copy.primitives.paginationSummary, { page: safePage, total: safeTotal })}
      </span>
      {nextHref ? (
        <Link href={nextHref} variant="subtle" className={styles.paginationButton}>
          <span>{copy.primitives.nextPage}</span>
          <ChevronRightIcon />
        </Link>
      ) : (
        <span className={cx(styles.paginationButton, styles.paginationDisabled)} aria-disabled="true">
          <span>{copy.primitives.nextPage}</span>
          <ChevronRightIcon />
        </span>
      )}
    </nav>
  );
}
