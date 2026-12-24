import type { InputHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
}

export function Switch({ label, className, id, ...props }: SwitchProps) {
  return (
    <label className={cx(styles.switchRow, className)} htmlFor={id}>
      <input {...props} id={id} type="checkbox" role="switch" className={styles.switchInput} />
      <span className={styles.switchTrack} aria-hidden="true">
        <span className={styles.switchThumb} />
      </span>
      <span className={styles.switchLabel}>{label}</span>
    </label>
  );
}
