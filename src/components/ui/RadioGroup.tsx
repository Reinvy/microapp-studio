import { cx } from './cx';
import styles from './ui.module.css';

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface RadioGroupProps {
  name: string;
  label: string;
  options: readonly RadioOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  orientation?: 'vertical' | 'horizontal';
  required?: boolean;
  help?: string;
  error?: string;
  className?: string;
}

export function RadioGroup({
  name,
  label,
  options,
  value,
  defaultValue,
  onChange,
  orientation = 'vertical',
  required = false,
  help,
  error,
  className,
}: RadioGroupProps) {
  const errorId = error ? `${name}-error` : undefined;
  const helpId = help ? `${name}-help` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <fieldset
      className={cx(styles.radioFieldset, className)}
      aria-describedby={describedBy}
      aria-invalid={error ? true : undefined}
    >
      <legend className={styles.fieldLabel}>
        {label}
        {required ? (
          <span aria-hidden="true" className={styles.requiredMark}>
            {' *'}
          </span>
        ) : null}
      </legend>
      {help ? (
        <p id={helpId} className={styles.fieldHelp}>
          {help}
        </p>
      ) : null}
      <div className={cx(styles.radioOptions, orientation === 'horizontal' && styles.radioOptions_horizontal)}>
        {options.map((option) => (
          <label key={option.value} className={styles.radioItem}>
            <input
              type="radio"
              name={name}
              value={option.value}
              className={styles.radioInput}
              checked={value !== undefined ? value === option.value : undefined}
              defaultChecked={value === undefined ? defaultValue === option.value : undefined}
              disabled={option.disabled}
              required={required}
              onChange={onChange ? () => onChange(option.value) : undefined}
            />
            <span className={styles.radioText}>
              <span className={styles.radioLabel}>{option.label}</span>
              {option.description ? <span className={styles.radioDesc}>{option.description}</span> : null}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={errorId} className={styles.fieldError}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
