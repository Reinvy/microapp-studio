import type { InputHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
}

export function Checkbox({ className, invalid, ...props }: CheckboxProps) {
  return (
    <input
      {...props}
      type="checkbox"
      aria-invalid={invalid ? true : props['aria-invalid']}
      className={cx(styles.checkbox, invalid && styles.controlInvalid, className)}
    />
  );
}
