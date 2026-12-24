import type { TextareaHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({ className, invalid, ...props }: TextareaProps) {
  const isInvalid = Boolean(invalid || props['aria-invalid'] === true || props['aria-invalid'] === 'true');
  return (
    <textarea
      {...props}
      aria-invalid={props['aria-invalid'] ?? (invalid ? true : undefined)}
      className={cx(styles.textarea, isInvalid && styles.controlInvalid, className)}
    />
  );
}
