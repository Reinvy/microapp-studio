'use client';

import NextLink from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode, RefObject } from 'react';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Checkbox } from '@/components/ui/Checkbox';
import { cx } from '@/components/ui/cx';
import { Field } from '@/components/ui/Field';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ExternalLinkIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Table } from '@/components/ui/Table';
import { Textarea } from '@/components/ui/Textarea';
import { copy, interpolate } from '@/lib/copy';
import type {
  AppDocumentV1,
  Block,
  Collection,
  Field as DocumentField,
  FormBlock,
} from '@/modules/apps/document';
import {
  fieldInputName,
  HONEYPOT_FIELD_NAME,
  INITIAL_PUBLIC_FORM_STATE,
  PUBLIC_FORM_HIDDEN_FIELDS,
  readFieldFormData,
  validateFieldValues,
} from '@/modules/records/fields';
import type { FieldValueMap, PublicFormState } from '@/modules/records/fields';
import styles from './AppRenderer.module.css';

export interface RenderRecord {
  id: string;
  data: Readonly<Record<string, unknown>>;
  createdAt?: string;
}

export type RecordsByCollection = Readonly<Record<string, readonly RenderRecord[]>>;

export type RendererNavigation =
  | { mode: 'public'; basePath: string }
  | { mode: 'preview'; onNavigate: (pageId: string) => void };

export interface PreviewSubmission {
  pageId: string;
  blockId: string;
  collectionKey: string;
  data: FieldValueMap;
}

export type RendererFormAdapter =
  | {
      mode: 'preview';
      onSubmit?: (submission: PreviewSubmission) => void;
    }
  | {
      mode: 'public';
      slug: string;
      action: (state: PublicFormState, formData: FormData) => Promise<PublicFormState>;
    };

export interface AppRendererProps {
  document: AppDocumentV1;
  pageId: string;
  recordsByCollection?: RecordsByCollection;
  navigation: RendererNavigation;
  form: RendererFormAdapter;
  className?: string;
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return copy.common.emptyValue;
  if (typeof value === 'boolean') return value ? copy.common.yes : copy.common.no;
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  return copy.common.emptyValue;
}

function useFocusFirstInvalid(
  formRef: RefObject<HTMLFormElement | null>,
  errors: Readonly<Record<string, string>>,
): void {
  const signature = Object.keys(errors)
    .map((key) => `${key}:${errors[key] ?? ''}`)
    .join('|');

  useEffect(() => {
    if (!signature) return;
    const form = formRef.current;
    if (!form) return;
    const firstInvalid = form.querySelector<HTMLElement>('[aria-invalid="true"]');
    firstInvalid?.focus();
  }, [formRef, signature]);
}

function FormSuccess({ block }: { block: FormBlock }) {
  return (
    <div className={styles.successPanel} role="status" aria-live="polite">
      <span className={styles.successIcon} aria-hidden="true">
        <CheckCircleIcon />
      </span>
      <p className={styles.successTitle}>{block.successTitle}</p>
      <p className={styles.successText}>{block.successText}</p>
    </div>
  );
}

function HoneypotField() {
  return (
    <div className={styles.honeypot} aria-hidden="true">
      <input
        type="text"
        name={HONEYPOT_FIELD_NAME}
        tabIndex={-1}
        autoComplete="off"
        className={styles.honeypotInput}
      />
    </div>
  );
}

interface FormFieldsProps {
  fields: readonly DocumentField[];
  values: Readonly<Record<string, string>>;
  errors: Readonly<Record<string, string>>;
  blockId: string;
  disabled?: boolean;
  onChange: (key: string, value: string) => void;
}

function FormFields({ fields, values, errors, blockId, disabled, onChange }: FormFieldsProps) {
  return (
    <div className={styles.formFields}>
      {fields.map((field) => {
        const id = `${blockId}-${field.key}`;
        const error = errors[field.key];
        const value = values[field.key] ?? '';
        const invalid = Boolean(error);

        if (field.type === 'checkbox') {
          return (
            <Field
              key={field.key}
              id={id}
              label={field.label}
              help={field.help}
              error={error}
              required={field.required}
              className={styles.checkboxField}
            >
              <Checkbox
                name={fieldInputName(field.key)}
                checked={value === 'on'}
                invalid={invalid}
                disabled={disabled}
                onChange={(event) => onChange(field.key, event.target.checked ? 'on' : '')}
              />
            </Field>
          );
        }

        if (field.type === 'longText') {
          return (
            <Field
              key={field.key}
              id={id}
              label={field.label}
              help={field.help}
              error={error}
              required={field.required}
            >
              <Textarea
                name={fieldInputName(field.key)}
                value={value}
                invalid={invalid}
                disabled={disabled}
                onChange={(event) => onChange(field.key, event.target.value)}
              />
            </Field>
          );
        }

        if (field.type === 'select') {
          return (
            <Field
              key={field.key}
              id={id}
              label={field.label}
              help={field.help}
              error={error}
              required={field.required}
            >
              <Select
                name={fieldInputName(field.key)}
                value={value}
                invalid={invalid}
                disabled={disabled}
                onChange={(event) => onChange(field.key, event.target.value)}
              >
                <option value="">{copy.renderer.selectPlaceholder}</option>
                {(field.options ?? []).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </Field>
          );
        }

        const inputType = field.type === 'email' ? 'email' : field.type === 'date' ? 'date' : 'text';
        const inputMode = field.type === 'number' ? 'decimal' : undefined;
        return (
          <Field
            key={field.key}
            id={id}
            label={field.label}
            help={field.help}
            error={error}
            required={field.required}
          >
            <Input
              name={fieldInputName(field.key)}
              type={inputType}
              inputMode={inputMode}
              value={value}
              invalid={invalid}
              disabled={disabled}
              onChange={(event) => onChange(field.key, event.target.value)}
            />
          </Field>
        );
      })}
    </div>
  );
}

function FormBlockShell({ children }: { children: ReactNode }) {
  return <div className={styles.formBlock}>{children}</div>;
}

function PublicFormBlock({
  block,
  collection,
  pageId,
  form,
}: {
  block: FormBlock;
  collection: Collection;
  pageId: string;
  form: Extract<RendererFormAdapter, { mode: 'public' }>;
}) {
  const [state, formAction, pending] = useActionState(form.action, INITIAL_PUBLIC_FORM_STATE);
  const [values, setValues] = useState<Record<string, string>>({});
  const [clientErrors, setClientErrors] = useState<Record<string, string> | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const fieldErrors = clientErrors ?? state.fieldErrors ?? {};
  const liveMessage =
    Object.keys(fieldErrors).length > 0
      ? copy.renderer.validationSummary
      : state.status === 'error'
        ? (state.formError ?? copy.renderer.formError)
        : '';

  useFocusFirstInvalid(formRef, fieldErrors);

  if (state.status === 'success') {
    return (
      <FormBlockShell>
        <FormSuccess block={block} />
      </FormBlockShell>
    );
  }

  const handleChange = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setClientErrors((current) => {
      if (!current || !(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return Object.keys(next).length > 0 ? next : null;
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (pending) {
      event.preventDefault();
      return;
    }
    if (form.mode !== 'public') return;
    const formData = new FormData(event.currentTarget);
    const honeypot = String(formData.get(HONEYPOT_FIELD_NAME) ?? '');
    if (honeypot.length > 0) return;
    const validation = validateFieldValues(
      collection.fields,
      readFieldFormData(collection.fields, formData),
    );
    if (!validation.ok) {
      event.preventDefault();
      setClientErrors(validation.fieldErrors);
      return;
    }
    setClientErrors(null);
  };

  return (
    <FormBlockShell>
      <form
        ref={formRef}
        action={formAction}
        onSubmit={handleSubmit}
        noValidate
        className={styles.form}
        aria-busy={pending || undefined}
      >
        <input type="hidden" name={PUBLIC_FORM_HIDDEN_FIELDS.slug} value={form.slug} readOnly />
        <input type="hidden" name={PUBLIC_FORM_HIDDEN_FIELDS.pageId} value={pageId} readOnly />
        <input type="hidden" name={PUBLIC_FORM_HIDDEN_FIELDS.blockId} value={block.id} readOnly />
        <FormFields
          fields={collection.fields}
          values={values}
          errors={fieldErrors}
          blockId={block.id}
          disabled={pending}
          onChange={handleChange}
        />
        <HoneypotField />
        <div className={styles.formLive} role="status" aria-live="polite" aria-atomic="true">
          {liveMessage}
        </div>
        <div className={styles.formActions}>
          <Button type="submit" loading={pending} disabled={pending}>
            {pending ? copy.renderer.submitting : block.submitLabel}
          </Button>
          {block.privacyNote ? <p className={styles.privacyNote}>{block.privacyNote}</p> : null}
        </div>
      </form>
    </FormBlockShell>
  );
}

function PreviewFormBlock({
  block,
  collection,
  pageId,
  form,
}: {
  block: FormBlock;
  collection: Collection;
  pageId: string;
  form: Extract<RendererFormAdapter, { mode: 'preview' }>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useFocusFirstInvalid(formRef, fieldErrors);

  if (success) {
    return (
      <FormBlockShell>
        <FormSuccess block={block} />
      </FormBlockShell>
    );
  }

  const handleChange = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const validation = validateFieldValues(
      collection.fields,
      readFieldFormData(collection.fields, formData),
    );
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      return;
    }
    setFieldErrors({});
    form.onSubmit?.({
      pageId,
      blockId: block.id,
      collectionKey: collection.key,
      data: validation.data,
    });
    setSuccess(true);
  };

  const liveMessage =
    Object.keys(fieldErrors).length > 0 ? copy.renderer.validationSummary : '';

  return (
    <FormBlockShell>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className={styles.form}>
        <FormFields
          fields={collection.fields}
          values={values}
          errors={fieldErrors}
          blockId={block.id}
          onChange={handleChange}
        />
        <HoneypotField />
        <div className={styles.formLive} role="status" aria-live="polite" aria-atomic="true">
          {liveMessage}
        </div>
        <div className={styles.formActions}>
          <Button type="submit">{block.submitLabel}</Button>
          {block.privacyNote ? <p className={styles.privacyNote}>{block.privacyNote}</p> : null}
        </div>
      </form>
    </FormBlockShell>
  );
}

export function AppRenderer({
  document,
  pageId,
  recordsByCollection,
  navigation,
  form,
  className,
}: AppRendererProps) {
  const page = document.pages.find((item) => item.id === pageId) ?? document.pages[0];
  if (!page) return null;

  const collections = new Map(document.collections.map((collection) => [collection.key, collection]));
  const pagesById = new Map(document.pages.map((item) => [item.id, item]));

  const renderBlock = (block: Block) => {
    switch (block.type) {
      case 'heading':
        return block.level === 2 ? (
          <h2 key={block.id} className={cx(styles.heading, styles.heading2)}>
            {block.text}
          </h2>
        ) : (
          <h3 key={block.id} className={cx(styles.heading, styles.heading3)}>
            {block.text}
          </h3>
        );

      case 'text':
        return (
          <p key={block.id} className={styles.paragraph}>
            {block.body}
          </p>
        );

      case 'callout':
        return (
          <Callout key={block.id} tone={block.tone} title={block.title}>
            {block.body}
          </Callout>
        );

      case 'divider':
        return <hr key={block.id} className={styles.divider} />;

      case 'form': {
        const collection = collections.get(block.collectionKey);
        if (!collection) {
          return (
            <p key={block.id} className={styles.missingReference}>
              {copy.renderer.missingCollection}
            </p>
          );
        }
        return form.mode === 'public' ? (
          <PublicFormBlock
            key={block.id}
            block={block}
            collection={collection}
            pageId={page.id}
            form={form}
          />
        ) : (
          <PreviewFormBlock
            key={block.id}
            block={block}
            collection={collection}
            pageId={page.id}
            form={form}
          />
        );
      }

      case 'records': {
        const collection = collections.get(block.collectionKey);
        if (!collection) {
          return (
            <p key={block.id} className={styles.missingReference}>
              {copy.renderer.missingCollection}
            </p>
          );
        }
        const columns = block.columns.flatMap((key) => {
          const field = collection.fields.find((item) => item.key === key);
          return field ? [{ key, field }] : [];
        });
        if (columns.length === 0) {
          return (
            <p key={block.id} className={styles.missingReference}>
              {copy.validation.document.missingColumn}
            </p>
          );
        }
        const rows = (recordsByCollection?.[collection.key] ?? []).slice(0, block.limit);
        return (
          <div key={block.id} className={styles.recordsBlock}>
            {rows.length === 0 ? (
              <p className={styles.recordsEmpty}>{block.emptyText}</p>
            ) : (
              <>
                <div className={styles.recordsTable}>
                  <Table
                    label={interpolate(copy.renderer.tableCaption, { name: collection.name })}
                  >
                    <thead>
                      <tr>
                        {columns.map(({ key, field }) => (
                          <th key={key} scope="col">
                            {field.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.id}>
                          {columns.map(({ key }) => (
                            <td key={key}>{formatCell(row.data[key])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
                <ul className={styles.recordsCards} aria-label={collection.name}>
                  {rows.map((row) => (
                    <li key={row.id} className={styles.recordCard}>
                      <dl className={styles.recordDefinitionList}>
                        {columns.map(({ key, field }) => (
                          <div key={key} className={styles.recordDefinition}>
                            <dt>{field.label}</dt>
                            <dd>{formatCell(row.data[key])}</dd>
                          </div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        );
      }

      case 'link': {
        const isExternal = block.target.type === 'url';
        if (block.target.type === 'page') {
          const targetPage = pagesById.get(block.target.pageId);
          if (!targetPage) {
            return (
              <p key={block.id} className={styles.missingReference}>
                {copy.renderer.missingLinkPage}
              </p>
            );
          }
          if (navigation.mode === 'preview') {
            return (
              <a
                key={block.id}
                href={`#halaman-${targetPage.id}`}
                className={styles.blockLink}
                onClick={(event) => {
                  event.preventDefault();
                  navigation.onNavigate(targetPage.id);
                }}
              >
                <span>{block.label}</span>
                <ArrowRightIcon />
              </a>
            );
          }
          const href =
            targetPage.path === ''
              ? navigation.basePath
              : `${navigation.basePath}/${targetPage.path}`;
          return (
            <NextLink key={block.id} href={href} className={styles.blockLink}>
              <span>{block.label}</span>
              <ArrowRightIcon />
            </NextLink>
          );
        }
        const url = block.target.url;
        return (
          <a
            key={block.id}
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={styles.blockLink}
            data-external={isExternal ? 'true' : undefined}
          >
            <span>{block.label}</span>
            <ExternalLinkIcon />
          </a>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div
      className={cx(styles.document, className)}
      data-theme={document.theme}
      data-page-width={page.width}
    >
      <div className={cx(styles.page, page.width === 'wide' ? styles.pageWide : styles.pageNarrow)}>
        <h1 className={styles.pageTitle}>{page.title}</h1>
        <div className={styles.blocks}>{page.blocks.map((block) => renderBlock(block))}</div>
      </div>
    </div>
  );
}
