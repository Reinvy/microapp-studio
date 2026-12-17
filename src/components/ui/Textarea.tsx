import type { TextareaHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({ className, invalid, ...props }: TextareaProps) {
  return (
    <textarea
      {...props}
      aria-invalid={invalid ? true : props['aria-invalid']}
      className={cx(styles.textarea, invalid && styles.controlInvalid, className)}
    />
  );
}
