import { copy } from '@/lib/copy';
import { cx } from './cx';
import styles from './ui.module.css';

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div role="status" aria-label={copy.primitives.skeletonLabel} className={cx(styles.skeleton, className)}>
      <span className={styles.srOnly}>{copy.primitives.skeletonLabel}</span>
      <span className={styles.skeletonBar} aria-hidden="true" />
    </div>
  );
}
