import type { SelectHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export function Select({ className, invalid, ...props }: SelectProps) {
  const isInvalid = Boolean(invalid || props['aria-invalid'] === true || props['aria-invalid'] === 'true');
  return (
    <select
      {...props}
      aria-invalid={props['aria-invalid'] ?? (invalid ? true : undefined)}
      className={cx(styles.select, isInvalid && styles.controlInvalid, className)}
    />
  );
}
