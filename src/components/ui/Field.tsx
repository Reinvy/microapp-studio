import type { ReactElement } from 'react';
import { cloneElement } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

interface FieldControlProps {
  id?: string;
  required?: boolean;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

export interface FieldProps<P extends FieldControlProps> {
  id: string;
  label: string;
  help?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactElement<P>;
}

export function Field<P extends FieldControlProps>({
  id,
  label,
  help,
  error,
  required,
  className,
  children,
}: FieldProps<P>) {
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined;
  const control = cloneElement(children, {
    id,
    required: required || children.props.required ? true : undefined,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
  } as Partial<P> & FieldControlProps);

  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {label}
      </label>
      {control}
      {help ? (
        <p id={helpId} className={styles.fieldHelp}>
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={styles.fieldError}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
