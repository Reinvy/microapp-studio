import type { InputHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
}

export function Checkbox({ className, invalid, ...props }: CheckboxProps) {
  const isInvalid = Boolean(invalid || props['aria-invalid'] === true || props['aria-invalid'] === 'true');
  return (
    <input
      {...props}
      type="checkbox"
      aria-invalid={props['aria-invalid'] ?? (invalid ? true : undefined)}
      className={cx(styles.checkbox, isInvalid && styles.controlInvalid, className)}
    />
  );
}
