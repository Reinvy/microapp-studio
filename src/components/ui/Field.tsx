import type { AriaAttributes, ReactElement } from 'react';
import { cloneElement } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

interface FieldControlProps extends Pick<AriaAttributes, 'aria-describedby' | 'aria-invalid'> {
  id?: string;
  required?: boolean;
  readOnly?: boolean;
}

export interface FieldProps<P extends FieldControlProps> {
  id: string;
  label: string;
  help?: string;
  error?: string;
  required?: boolean;
  orientation?: 'vertical' | 'horizontal';
  counter?: { current: number; max: number };
  className?: string;
  children: ReactElement<P>;
}

export function Field<P extends FieldControlProps>({
  id,
  label,
  help,
  error,
  required,
  orientation = 'vertical',
  counter,
  className,
  children,
}: FieldProps<P>) {
  const controlId = children.props.id ?? id;
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const counterId = counter ? `${id}-counter` : undefined;

  const describedBy =
    [
      children.props['aria-describedby'],
      helpId,
      errorId,
      counterId,
    ]
      .filter((part): part is string => Boolean(part))
      .join(' ') || undefined;

  const childInvalid = children.props['aria-invalid'];
  const ariaInvalid =
    error || childInvalid === true || childInvalid === 'true'
      ? true
      : childInvalid;

  const isRequired = required || children.props.required ? true : undefined;

  const control = cloneElement(children, {
    id: controlId,
    required: isRequired,
    'aria-describedby': describedBy,
    'aria-invalid': ariaInvalid,
  } as Partial<P> & FieldControlProps);

  return (
    <div
      className={cx(
        styles.field,
        orientation === 'horizontal' && styles.field_horizontal,
        className,
      )}
      data-orientation={orientation}
    >
      <label htmlFor={controlId} className={styles.fieldLabel}>
        <span>{label}</span>
        {isRequired ? (
          <span aria-hidden="true" className={styles.requiredMark}>
            *
          </span>
        ) : null}
      </label>
      <div className={styles.fieldControl}>{control}</div>
      {counter ? (
        <p id={counterId} className={styles.fieldCounter}>
          {counter.current}/{counter.max}
        </p>
      ) : null}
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
