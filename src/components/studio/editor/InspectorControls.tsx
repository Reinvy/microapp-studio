'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, ChevronDown, Palette, Search, X } from 'lucide-react';
import { COLOR_TOKENS } from '@/modules/apps/node-schema';
import { CURATED_ICON_NAMES } from '@/modules/canvas/icon-names';
import { contrastRatio } from '@/modules/canvas/contrast';
import { copy, interpolate } from '@/lib/copy';
import { PaletteIcon } from './palette-icons';
import styles from './panels.module.css';

export const DEFAULT_HEX_SWATCHES = [
  '#1B1714',
  '#5F554B',
  '#B4330F',
  '#1D4ED8',
  '#F2B233',
  '#16704A',
  '#1E4FA3',
  '#B3261E',
  '#FFFFFF',
  '#FFF7E8',
  '#F7EAD2',
  '#FBE3D6',
];

export function CollapsibleSection({
  title,
  children,
  defaultOpen = true,
  rightSlot,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  rightSlot?: ReactNode;
}) {
  return (
    <details className={styles.details} open={defaultOpen}>
      <summary className={styles.detailsSummary}>
        <span>{title}</span>
        {rightSlot}
      </summary>
      <div className={styles.detailsBody}>{children}</div>
    </details>
  );
}

export function SelectField<T extends string = string>({
  label,
  value,
  onChange,
  options,
  help,
  invalid,
  disabled,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  help?: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <select
        id={id}
        className={styles.select}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {help ? <p className={styles.hint}>{help}</p> : null}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  maxLength,
  multiline = false,
  rows = 4,
  placeholder,
  help,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  help?: string;
  error?: string;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <div className={styles.rowBetween}>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        {maxLength !== undefined ? (
          <span className={styles.labelMuted}>
            {interpolate(copy.canvas.inspector.charCountLabel, {
              count: value.length,
              max: maxLength,
            })}
          </span>
        ) : null}
      </div>
      {multiline ? (
        <textarea
          id={id}
          className={`${styles.textarea} ${error ? styles.inputInvalid : ''}`}
          value={value}
          rows={rows}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-invalid={Boolean(error) || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          id={id}
          type="text"
          className={`${styles.input} ${error ? styles.inputInvalid : ''}`}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-invalid={Boolean(error) || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {error ? <p className={styles.error}>{error}</p> : null}
      {help && !error ? <p className={styles.hint}>{help}</p> : null}
    </div>
  );
}

/**
 * Keeps raw text visible while the user types through invalid intermediate states
 * (regex paths, minLength-1 names, hex codes). Only commits valid values to the document,
 * never reverts on blur, and Escape restores the last committed value.
 */
export function BufferedTextField({
  label,
  value,
  onCommit,
  validate,
  invalidMessage,
  maxLength,
  help,
  placeholder,
  multiline = false,
  rows = 3,
  mono = false,
}: {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  validate: (next: string) => boolean;
  invalidMessage: string;
  maxLength?: number;
  help?: string;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  mono?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [dirty, setDirty] = useState(false);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current || !dirty) {
      setDraft(value);
      setDirty(false);
    }
  }, [value, dirty]);

  const invalid = !validate(draft);
  const handleChange = (next: string) => {
    setDraft(next);
    setDirty(true);
    if (validate(next)) onCommit(next);
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setDraft(value);
      setDirty(false);
    }
  };

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          className={`${styles.textarea} ${invalid ? styles.inputInvalid : ''}`}
          style={mono ? { fontFamily: 'var(--font-mono)' } : undefined}
          value={draft}
          rows={rows}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          onFocus={() => {
            focusedRef.current = true;
          }}
          onBlur={() => {
            focusedRef.current = false;
            if (draft === value) setDirty(false);
          }}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      ) : (
        <input
          id={id}
          type="text"
          className={`${styles.input} ${invalid ? styles.inputInvalid : ''}`}
          style={mono ? { fontFamily: 'var(--font-mono)' } : undefined}
          value={draft}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          onFocus={() => {
            focusedRef.current = true;
          }}
          onBlur={() => {
            focusedRef.current = false;
            if (draft === value) setDirty(false);
          }}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      )}
      {invalid ? <p className={styles.error}>{invalidMessage}</p> : null}
      {help && !invalid ? <p className={styles.hint}>{help}</p> : null}
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  allowEmpty = false,
  unit,
  help,
}: {
  label: string;
  value: number | undefined;
  onChange: (next: number | undefined) => void;
  min: number;
  max: number;
  step?: number;
  allowEmpty?: boolean;
  unit?: string;
  help?: string;
}) {
  const id = useId();
  const committed = value !== undefined ? String(value) : '';
  const [draftState, setDraftState] = useState<{ base: string; value: string }>({
    base: committed,
    value: committed,
  });
  const draft = draftState.base === committed ? draftState.value : committed;

  const commitText = (raw: string) => {
    setDraftState({ base: committed, value: raw });
    if (raw.trim() === '') {
      if (allowEmpty) onChange(undefined);
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onChange(parsed);
    }
  };

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.labelMuted}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        className={styles.input}
        value={draft}
        min={min}
        max={max}
        step={step}
        onBlur={() => setDraftState({ base: committed, value: committed })}
        onChange={(event) => commitText(event.target.value)}
      />
      {unit ? <span className={styles.hint}>{unit}</span> : null}
      {help ? <p className={styles.hint}>{help}</p> : null}
    </div>
  );
}

export function SegmentedField<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
}) {
  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      <div className={styles.segmented} role="group" aria-label={label}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              className={`${styles.segmentBtn} ${active ? styles.segmentBtnActive : ''}`}
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
            >
              {opt.icon}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CheckboxField({
  label,
  checked,
  onChange,
  help,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  help?: string;
}) {
  return (
    <div className={styles.field}>
      <label className={styles.checkboxRow}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{label}</span>
      </label>
      {help ? <p className={styles.hint}>{help}</p> : null}
    </div>
  );
}

export function ColorControl({
  label,
  value,
  onChange,
  themePalette,
  contrastWith,
  allowClear = true,
}: {
  label: string;
  value: string | undefined;
  onChange: (next: string | undefined) => void;
  themePalette: Record<string, string>;
  /** Background hex to compare against `value` for a live WCAG contrast estimate. */
  contrastWith?: string;
  allowClear?: boolean;
}) {
  const pickerHex =
    value && value.startsWith('#') ? value : (themePalette.primary ?? '#B4330F');

  const isToken = Boolean(value && COLOR_TOKENS.includes(value as (typeof COLOR_TOKENS)[number]));
  const selectValue = !value && allowClear ? '__clear__' : isToken ? value! : '__custom__';
  const swatchBackground = value
    ? isToken
      ? (themePalette[value] ?? themePalette.fg)
      : value
    : themePalette.surface;
  const ratio =
    value && contrastWith ? contrastRatio(resolveHex(value, themePalette), contrastWith) : 0;

  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      <select
        className={styles.select}
        aria-label={`${label} — ${copy.canvas.inspector.colorTokenLabel}`}
        value={selectValue}
        onChange={(event) => {
          const next = event.target.value;
          if (next === '__clear__') {
            onChange(undefined);
          } else if (next === '__custom__') {
            onChange(pickerHex);
          } else {
            onChange(next);
          }
        }}
      >
        {allowClear ? (
          <option value="__clear__">{copy.canvas.inspector.colorFollowThemeOption}</option>
        ) : null}
        {COLOR_TOKENS.map((token) => (
          <option key={token} value={token}>
            {copy.canvas.inspector.tokenLabels[token]}
          </option>
        ))}
        <option value="__custom__">{copy.canvas.inspector.colorCustomOption}</option>
      </select>
      <div className={styles.colorRow}>
        <input
          type="color"
          className={styles.colorPicker}
          value={isHex(value) ? value! : (swatchBackground ?? '').startsWith('#') ? swatchBackground : '#B4330F'}
          aria-label={label}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
        <BufferedHexInput value={isHex(value) ? value! : ''} onCommit={onChange} />
        <span className={styles.labelMuted} aria-hidden="true">
          <Palette size={16} />
        </span>
      </div>
      <div className={styles.swatchRow} role="group" aria-label={copy.canvas.inspector.colorSwatchesLabel}>
        {DEFAULT_HEX_SWATCHES.map((hex) => (
          <button
            key={hex}
            type="button"
            className={`${styles.swatch} ${value?.toUpperCase() === hex.toUpperCase() ? styles.swatchActive : ''}`}
            style={{ backgroundColor: hex }}
            aria-label={`${copy.canvas.inspector.hexColorLabel} ${hex}`}
            title={hex}
            onClick={() => {
              onChange(hex);
            }}
          />
        ))}
      </div>
      {ratio > 0 ? (
        <p className={ratio >= 4.5 ? styles.okBox : styles.warningBox}>
          {ratio >= 4.5
            ? interpolate(copy.canvas.inspector.contrastGood, { ratio: ratio.toFixed(1) })
            : interpolate(copy.canvas.inspector.contrastBad, { ratio: ratio.toFixed(1) })}
        </p>
      ) : null}
    </div>
  );
}

function isHex(value: string | undefined): boolean {
  return Boolean(value && /^#[0-9a-fA-F]{6}$/.test(value));
}

function resolveHex(value: string, palette: Record<string, string>): string {
  if (isHex(value)) return value;
  return palette[value] ?? palette.fg ?? '#1B1714';
}

function BufferedHexInput({
  value,
  onCommit,
}: {
  value: string;
  onCommit: (next: string) => void;
}) {
  return (
    <BufferedTextField
      label={copy.canvas.inspector.hexColorLabel}
      value={value}
      validate={(v) => /^#[0-9a-fA-F]{6}$/.test(v) || v === ''}
      invalidMessage={copy.canvas.inspector.colorInvalidHint}
      placeholder="#1B1714"
      mono
      onCommit={(next) => {
        if (isHex(next)) onCommit(next);
      }}
    />
  );
}

export function IconPicker({
  label,
  value,
  onChange,
  allowNone = false,
}: {
  label: string;
  value: string | undefined;
  onChange: (next: string | undefined) => void;
  allowNone?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = CURATED_ICON_NAMES.filter((name) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className={styles.field} ref={wrapRef}>
      <span className={styles.label}>{label}</span>
      <button
        type="button"
        className={styles.input}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={styles.row}>
          <PaletteIcon name={value ?? 'Star'} size={16} />
          <span>{value || copy.canvas.inspector.noIcon}</span>
          <ChevronDown size={14} />
        </span>
      </button>
      {open ? (
        <div className={styles.stackSm}>
          <div className={styles.searchRow}>
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              className={styles.searchInput}
              placeholder={copy.canvas.inspector.iconSearchPlaceholder}
              aria-label={copy.canvas.inspector.iconSearchLabel}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button
              type="button"
              className={styles.iconBtnSm}
              aria-label={copy.canvas.palette.clearSearch}
              onClick={() => setQuery('')}
            >
              <X size={14} />
            </button>
          </div>
          <div className={styles.iconGrid} role="group" aria-label={label}>
            {allowNone ? (
              <button
                type="button"
                className={`${styles.iconOption} ${!value ? styles.iconOptionSelected : ''}`}
                title={copy.canvas.inspector.noIcon}
                aria-label={copy.canvas.inspector.noIcon}
                onClick={() => {
                  onChange(undefined);
                  setOpen(false);
                }}
              >
                <X size={14} />
              </button>
            ) : null}
            {filtered.map((name) => (
              <button
                key={name}
                type="button"
                className={`${styles.iconOption} ${value === name ? styles.iconOptionSelected : ''}`}
                title={name}
                aria-label={name}
                aria-pressed={value === name}
                onClick={() => {
                  onChange(name);
                  setOpen(false);
                }}
              >
                <PaletteIcon name={name} size={16} />
              </button>
            ))}
          </div>
          {value ? (
            <p className={styles.hint}>
              <Check size={12} aria-hidden="true" /> {value}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
