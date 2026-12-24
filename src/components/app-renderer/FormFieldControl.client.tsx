'use client';

import { useRef } from 'react';
import type { CSSProperties, FocusEvent, ReactNode } from 'react';
import { copy } from '@/lib/copy';
import type { Field } from '@/modules/apps/document';
import type { FormFieldCanvasNode } from '@/modules/apps/form-binding';
import type { Breakpoint } from '@/modules/apps/node-schema';
import { fieldInputName } from '@/modules/records/fields';
import {
  nodeAppearanceToCss,
  resolveAppearanceAtBreakpoint,
} from '@/modules/canvas/style';
import { cx } from '@/components/ui/cx';
import { useFormFieldsContext } from './form-context';
import { CuratedIcon } from './icons-map';
import type { RendererMode } from './types';
import styles from './AppRenderer.module.css';

export interface FormFieldBindingInfo {
  effectiveField?: Field;
  missing: boolean;
  mismatch: boolean;
}

export interface FormFieldControlProps {
  node: FormFieldCanvasNode;
  mode: RendererMode;
  breakpoint: Breakpoint;
  entry?: FormFieldBindingInfo;
}

const ROOT_OUTER_KEYS = [
  'marginTop',
  'marginBottom',
  'alignSelf',
  'position',
  'left',
  'top',
  'width',
  'zIndex',
] as const;

const CONTROL_KEYS = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'borderRadius',
  'borderWidth',
  'borderStyle',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
] as const;

function pickKeys(source: CSSProperties, keys: readonly string[]): CSSProperties {
  const out: Record<string, string | number> = {};
  for (const key of keys) {
    const value = (source as Record<string, string | number | undefined>)[key];
    if (value !== undefined) out[key] = value;
  }
  return out as CSSProperties;
}

function customPropsOnly(source: CSSProperties): CSSProperties {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(source)) {
    if (key.startsWith('--') && (typeof value === 'string' || typeof value === 'number')) {
      out[key] = value;
    }
  }
  return out as CSSProperties;
}

export function FormFieldControl({ node, mode, breakpoint, entry }: FormFieldControlProps) {
  const formCtx = useFormFieldsContext();
  const fieldsetRef = useRef<HTMLFieldSetElement | null>(null);
  const effective = resolveAppearanceAtBreakpoint(node, breakpoint);
  const appearanceCss = nodeAppearanceToCss(effective, node.hoverStyle);
  const rootStyle: CSSProperties = {
    ...customPropsOnly(appearanceCss),
    ...pickKeys(appearanceCss, ROOT_OUTER_KEYS),
    ...(mode === 'edit' && effective.hidden ? { opacity: 0.38 } : {}),
  };
  const controlStyle = pickKeys(appearanceCss, CONTROL_KEYS);
  const rootClass = cx(
    styles.nodeRoot,
    styles.fieldNode,
    styles.fieldControl,
    Boolean(node.hoverStyle && Object.keys(node.hoverStyle).length > 0) && styles.hoverable,
    mode === 'edit' && effective.hidden && styles.nodeHiddenEdit,
  );

  const rootAttrs = {
    id: node.id,
    'data-node-id': node.id,
    'data-node-type': node.type,
    ...(mode === 'edit' && effective.hidden ? { 'data-node-hidden': 'true' } : {}),
  };

  if (!formCtx) {
    if (mode === 'public') return null;
    return (
      <div {...rootAttrs} className={rootClass} style={rootStyle}>
        <div className={styles.placeholderCard}>
          <CuratedIcon name="TextCursorInput" size={20} decorative />
          <p className={styles.placeholderBody}>{copy.render.outsideFormNotice}</p>
        </div>
      </div>
    );
  }

  const field = entry?.effectiveField;
  const invalidBinding = !field || entry?.missing || entry?.mismatch;
  if (invalidBinding || !field) {
    if (mode === 'public') return null;
    const notice = entry?.mismatch ? copy.render.fieldTypeMismatch : copy.render.missingField;
    return (
      <div {...rootAttrs} className={rootClass} style={rootStyle}>
        <div className={styles.placeholderCard}>
          <CuratedIcon name="AlertCircle" size={20} decorative />
          <p className={styles.placeholderTitle}>{notice}</p>
        </div>
      </div>
    );
  }

  const inputId = `field-${node.id}`;
  const errorId = `${inputId}-error`;
  const helpId = `${inputId}-help`;
  const errorText = formCtx.errors[field.key];
  const describedBy = [errorText ? errorId : undefined, field.help ? helpId : undefined]
    .filter(Boolean)
    .join(' ') || undefined;
  const name = fieldInputName(field.key);

  const handleChangeValue = (value: unknown): void => {
    formCtx.onFieldChange(field, value);
  };
  const handleBlurValue = (value: unknown): void => {
    formCtx.onFieldBlur(field, value);
  };
  const handleInputBlur = (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>): void => {
    const value =
      event.currentTarget instanceof HTMLInputElement && event.currentTarget.type === 'checkbox'
        ? event.currentTarget.checked
        : event.currentTarget.value;
    handleBlurValue(value);
  };

  const requiredStar = field.required ? (
    <span className={styles.requiredMark} aria-hidden="true">
      *
    </span>
  ) : null;

  const labelContent = (
    <>
      <span>{field.label}</span>
      {requiredStar}
    </>
  );

  const metaNodes = (
    <>
      {field.help ? (
        <p id={helpId} className={styles.fieldHelp}>
          {field.help}
        </p>
      ) : null}
      {errorText ? (
        <p id={errorId} className={styles.fieldError}>
          {errorText}
        </p>
      ) : null}
    </>
  );

  if (node.type === 'fieldRadio') {
    return (
      <div {...rootAttrs} className={rootClass} style={rootStyle}>
        <fieldset
          ref={fieldsetRef}
          className={styles.fieldset}
          aria-invalid={errorText ? 'true' : undefined}
          aria-describedby={describedBy}
          onBlur={() => {
            const checked = fieldsetRef.current?.querySelector<HTMLInputElement>(
              'input[type="radio"]:checked',
            );
            handleBlurValue(checked ? checked.value : '');
          }}
        >
          <legend className={cx(styles.legend, node.props.hideLabel && styles.srOnly)}>
            {labelContent}
          </legend>
          <div className={styles.choiceList} style={controlStyle}>
            {(field.options ?? []).map((option) => (
              <label key={option} className={styles.choiceRow}>
                <input
                  type="radio"
                  name={name}
                  value={option}
                  required={field.required}
                  disabled={mode === 'edit'}
                  defaultChecked={field.defaultValue === option}
                  className={styles.choiceInput}
                  onChange={(event) => handleChangeValue(event.currentTarget.value)}
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {metaNodes}
      </div>
    );
  }

  if (node.type === 'fieldCheckbox') {
    return (
      <div {...rootAttrs} className={rootClass} style={rootStyle}>
        <div className={styles.checkboxRow}>
          <label htmlFor={inputId} className={styles.checkboxRow} style={controlStyle}>
            <input
              id={inputId}
              type="checkbox"
              name={name}
              required={field.required}
              disabled={mode === 'edit'}
              defaultChecked={field.defaultValue === 'true'}
              aria-invalid={errorText ? 'true' : undefined}
              aria-describedby={describedBy}
              className={styles.checkboxInput}
              onChange={(event) => handleChangeValue(event.currentTarget.checked)}
              onBlur={handleInputBlur}
            />
            <span className={node.props.hideLabel ? styles.srOnly : undefined}>{field.label}</span>
          </label>
          {requiredStar}
        </div>
        {metaNodes}
      </div>
    );
  }

  let control: ReactNode;
  const sharedProps = {
    id: inputId,
    name,
    required: field.required,
    disabled: mode === 'edit',
    'aria-invalid': errorText ? ('true' as const) : undefined,
    'aria-describedby': describedBy,
    onBlur: handleInputBlur,
  };

  switch (node.type) {
    case 'fieldTextarea':
      control = (
        <textarea
          {...sharedProps}
          rows={4}
          placeholder={field.placeholder}
          minLength={field.minLength && field.minLength > 0 ? field.minLength : undefined}
          maxLength={field.maxLength}
          defaultValue={field.defaultValue ?? ''}
          className={styles.textarea}
          style={controlStyle}
          onChange={(event) => handleChangeValue(event.currentTarget.value)}
        />
      );
      break;
    case 'fieldSelect':
      control = (
        <select
          {...sharedProps}
          defaultValue={field.defaultValue ?? ''}
          className={styles.select}
          style={controlStyle}
          onChange={(event) => handleChangeValue(event.currentTarget.value)}
        >
          <option value="">{field.placeholder || copy.render.selectPlaceholder}</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
      break;
    case 'fieldNumber':
      control = (
        <input
          {...sharedProps}
          type="number"
          inputMode="decimal"
          step="any"
          min={field.min}
          max={field.max}
          placeholder={field.placeholder}
          defaultValue={field.defaultValue ?? ''}
          className={styles.input}
          style={controlStyle}
          onChange={(event) => handleChangeValue(event.currentTarget.value)}
        />
      );
      break;
    case 'fieldDate':
      control = (
        <input
          {...sharedProps}
          type="date"
          defaultValue={field.defaultValue ?? ''}
          className={styles.input}
          style={controlStyle}
          onChange={(event) => handleChangeValue(event.currentTarget.value)}
        />
      );
      break;
    case 'fieldEmail':
      control = (
        <input
          {...sharedProps}
          type="email"
          autoComplete="email"
          placeholder={field.placeholder}
          maxLength={field.maxLength ?? 254}
          defaultValue={field.defaultValue ?? ''}
          className={styles.input}
          style={controlStyle}
          onChange={(event) => handleChangeValue(event.currentTarget.value)}
        />
      );
      break;
    default:
      control = (
        <input
          {...sharedProps}
          type="text"
          inputMode={field.format === 'phone' ? 'tel' : undefined}
          placeholder={field.placeholder}
          minLength={field.minLength && field.minLength > 0 ? field.minLength : undefined}
          maxLength={field.maxLength ?? 500}
          defaultValue={field.defaultValue ?? ''}
          className={styles.input}
          style={controlStyle}
          onChange={(event) => handleChangeValue(event.currentTarget.value)}
        />
      );
      break;
  }

  return (
    <div {...rootAttrs} className={rootClass} style={rootStyle}>
      <div className={node.props.hideLabel ? undefined : styles.labelRow}>
        <label htmlFor={inputId} className={cx(styles.fieldLabel, node.props.hideLabel && styles.srOnly)}>
          {field.label}
        </label>
        {!node.props.hideLabel ? requiredStar : null}
      </div>
      {control}
      {metaNodes}
    </div>
  );
}
