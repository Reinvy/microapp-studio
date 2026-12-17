import type { InputHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export function Input({ className, invalid, ...props }: InputProps) {
  return (
    <input
      {...props}
      aria-invalid={invalid ? true : props['aria-invalid']}
      className={cx(styles.input, invalid && styles.controlInvalid, className)}
    />
  );
}
