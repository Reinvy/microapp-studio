import type { InputHTMLAttributes, RefAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement>, RefAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export function Input({ className, invalid, ...props }: InputProps) {
  const isInvalid = Boolean(invalid || props['aria-invalid'] === true || props['aria-invalid'] === 'true');
  return (
    <input
      {...props}
      aria-invalid={props['aria-invalid'] ?? (invalid ? true : undefined)}
      className={cx(styles.input, isInvalid && styles.controlInvalid, className)}
    />
  );
}
