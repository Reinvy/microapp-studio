'use client';

import { useId, useState } from 'react';
import { Checkbox } from '@/components/ui/Checkbox';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { copy, interpolate } from '@/lib/copy';
import type { AppDocumentV1, Block, BlockType } from '@/modules/apps/document';
import styles from './EditorControls.module.css';

function compactText(value: string): string {
  const compact = value.replace(/\s+/g, ' ').trim();
  return compact.length > 48 ? `${compact.slice(0, 47)}…` : compact;
}

export function blockTypeLabel(type: BlockType): string {
  return copy.editor.blocks.types[type];
}

export function blockSummary(block: Block, document: AppDocumentV1): string {
  switch (block.type) {
    case 'heading':
      return compactText(block.text);
    case 'text':
      return compactText(block.body);
    case 'callout':
      return compactText(block.title ?? block.body);
    case 'divider':
      return copy.editor.blocks.types.divider;
    case 'form':
    case 'records': {
      const collection = document.collections.find((item) => item.key === block.collectionKey);
      return compactText(collection?.name ?? block.collectionKey);
    }
    case 'link':
      return compactText(block.label);
  }
}

interface TextDraft {
  source: string;
  value: string;
  error?: string;
}

export interface TextControlProps {
  id?: string;
  label: string;
  value: string;
  onCommit: (value: string) => void;
  maxLength: number;
  required?: boolean;
  help?: string;
  multiline?: boolean;
  validate?: (value: string) => string | undefined;
}

export function TextControl({
  id: idProp,
  label,
  value,
  onCommit,
  maxLength,
  required = true,
  help,
  multiline = false,
  validate,
}: TextControlProps) {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const [draft, setDraft] = useState<TextDraft>({
    source: value,
    value,
    error: undefined,
  });

  const active = draft.source === value;
  const local = active ? draft.value : value;
  const error = active ? draft.error : undefined;

  const check = (raw: string): string | undefined => {
    if (raw.length > maxLength) {
      return interpolate(copy.editor.inspector.tooLong, { max: maxLength });
    }
    if (required && raw.trim().length === 0) return copy.editor.inspector.required;
    if (raw.length === 0) return undefined;
    return validate?.(raw);
  };

  const handleChange = (raw: string) => {
    const nextError = check(raw);
    setDraft({ source: value, value: raw, error: nextError });
    if (!nextError) onCommit(raw);
  };

  const handleBlur = () => {
    const nextError = check(local);
    if (nextError) {
      setDraft({ source: value, value, error: undefined });
    } else {
      setDraft({ source: value, value: local, error: undefined });
    }
  };

  return (
    <Field id={id} label={label} help={help} error={error} required={required}>
      {multiline ? (
        <Textarea
          id={id}
          value={local}
          onChange={(event) => handleChange(event.target.value)}
          onBlur={handleBlur}
          rows={4}
        />
      ) : (
        <Input
          id={id}
          type="text"
          value={local}
          onChange={(event) => handleChange(event.target.value)}
          onBlur={handleBlur}
        />
      )}
    </Field>
  );
}

interface NumberDraft {
  source: number;
  value: string;
  error?: string;
}

export interface NumberControlProps {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}

export function NumberControl({
  id: idProp,
  label,
  value,
  min,
  max,
  onCommit,
}: NumberControlProps) {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const [draft, setDraft] = useState<NumberDraft>({
    source: value,
    value: String(value),
    error: undefined,
  });

  const active = draft.source === value;
  const local = active ? draft.value : String(value);
  const error = active ? draft.error : undefined;

  const parse = (raw: string): number | undefined => {
    if (!/^\d+$/.test(raw.trim())) return undefined;
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) return undefined;
    return parsed;
  };

  const handleChange = (raw: string) => {
    const parsed = parse(raw);
    if (parsed === undefined) {
      setDraft({
        source: value,
        value: raw,
        error: copy.editor.inspector.recordsLimitInvalid,
      });
      return;
    }
    setDraft({ source: value, value: raw, error: undefined });
    onCommit(parsed);
  };

  const handleBlur = () => {
    if (parse(local) === undefined) {
      setDraft({ source: value, value: String(value), error: undefined });
    } else {
      setDraft({ source: value, value: local, error: undefined });
    }
  };

  return (
    <Field id={id} label={label} error={error} required>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={local}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={handleBlur}
      />
    </Field>
  );
}

function parseOptions(raw: string): string[] | null {
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length < 1 || lines.length > 20) return null;
  if (new Set(lines).size !== lines.length) return null;
  if (lines.some((line) => line.length > 60)) return null;
  return lines;
}

interface OptionsDraft {
  base: string;
  value: string;
  error?: string;
  focused: boolean;
}

export interface OptionsControlProps {
  id?: string;
  label: string;
  value: readonly string[];
  onCommit: (options: string[]) => void;
}

export function OptionsControl({
  id: idProp,
  label,
  value,
  onCommit,
}: OptionsControlProps) {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const current = value.join('\n');
  const [draft, setDraft] = useState<OptionsDraft>({
    base: current,
    value: current,
    error: undefined,
    focused: false,
  });

  const useExternal = !draft.focused && draft.base !== current;
  const local = useExternal ? current : draft.value;
  const error = useExternal ? undefined : draft.error;

  const handleFocus = () => {
    setDraft({
      base: current,
      value: useExternal ? current : draft.value,
      error: useExternal ? undefined : draft.error,
      focused: true,
    });
  };

  const handleChange = (raw: string) => {
    const parsed = parseOptions(raw);
    if (!parsed) {
      setDraft({
        base: current,
        value: raw,
        error: copy.editor.collections.fieldOptionsInvalid,
        focused: true,
      });
      return;
    }
    setDraft({ base: current, value: raw, error: undefined, focused: true });
    onCommit(parsed);
  };

  const handleBlur = () => {
    const parsed = parseOptions(local);
    if (!parsed) {
      setDraft({
        base: current,
        value: current,
        error: undefined,
        focused: false,
      });
      return;
    }
    setDraft({
      base: current,
      value: parsed.join('\n'),
      error: undefined,
      focused: false,
    });
  };

  return (
    <Field id={id} label={label} error={error} required>
      <Textarea
        id={id}
        value={local}
        rows={4}
        onFocus={handleFocus}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={handleBlur}
      />
    </Field>
  );
}

export interface CheckboxRowProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  describedBy?: string;
}

export function CheckboxRow({
  label,
  checked,
  onChange,
  disabled = false,
  describedBy,
}: CheckboxRowProps) {
  return (
    <label className={styles.checkboxRow}>
      <Checkbox
        checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
