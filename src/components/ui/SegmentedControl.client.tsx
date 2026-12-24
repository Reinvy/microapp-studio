'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface SegmentedControlOption<T extends string = string> {
  value: T;
  label: string;
  icon?: ReactNode;
  hideLabel?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  label: string;
  options: readonly SegmentedControlOption<T>[];
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string = string>({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  size = 'md',
  fullWidth = false,
  className,
}: SegmentedControlProps<T>) {
  const firstValue = options[0]?.value;
  const [internalValue, setInternalValue] = useState<T | undefined>(defaultValue ?? firstValue);
  const activeValue = value !== undefined ? value : internalValue;

  const handleSelect = (nextValue: T) => {
    if (value === undefined) setInternalValue(nextValue);
    onValueChange?.(nextValue);
  };

  return (
    <div
      role="group"
      aria-label={label}
      className={cx(styles.segmented, size === 'sm' && styles.segmented_sm, fullWidth && styles.segmentedFull, className)}
    >
      {options.map((option) => {
        const selected = option.value === activeValue;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            aria-label={option.hideLabel ? option.label : undefined}
            title={option.hideLabel ? option.label : undefined}
            className={cx(styles.segmentedButton, selected && styles.segmentedButtonSelected)}
            onClick={() => handleSelect(option.value)}
          >
            {option.icon ? (
              <span className={styles.segmentedIcon} aria-hidden="true">
                {option.icon}
              </span>
            ) : null}
            {option.hideLabel ? (
              <span className={styles.srOnly}>{option.label}</span>
            ) : (
              <span>{option.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
