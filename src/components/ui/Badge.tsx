import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'error' | 'info' | 'draft' | 'published';

export interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}

export function Badge({ children, tone = 'neutral', className }: BadgeProps) {
  return (
    <span className={cx(styles.badge, className)} data-tone={tone}>
      <span className={styles.badgeDot} aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}
