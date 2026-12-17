import type { SelectHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export function Select({ className, invalid, ...props }: SelectProps) {
  return (
    <select
      {...props}
      aria-invalid={invalid ? true : props['aria-invalid']}
      className={cx(styles.select, invalid && styles.controlInvalid, className)}
    />
  );
}
