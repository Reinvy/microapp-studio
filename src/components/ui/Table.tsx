import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface TableProps {
  label: string;
  children: ReactNode;
  className?: string;
}

export function Table({ label, children, className }: TableProps) {
  return (
    <div
      className={cx(styles.tableWrap, className)}
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table className={styles.table} aria-label={label}>
        {children}
      </table>
    </div>
  );
}
