'use client';

import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet.client';
import { Table } from '@/components/ui/Table';
import { Textarea } from '@/components/ui/Textarea';
import { PlusIcon } from '@/components/ui/icons';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy, interpolate } from '@/lib/copy';
import { formatDateTime } from '@/lib/format';
import type { Collection, Field as DocumentField } from '@/modules/apps/document';
import type { RecordListItem } from '@/modules/records/types';
import {
  fieldInputName,
  readFieldFormData,
  validateFieldValues,
} from '@/modules/records/fields';
import {
  createRecordAction,
  deleteRecordAction,
  updateRecordAction,
} from './actions';
import styles from './data.module.css';

export interface RecordsManagerProps {
  appId: string;
  collection: Collection;
  records: RecordListItem[];
  total: number;
  query: string;
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return copy.common.emptyValue;
  if (typeof value === 'boolean') return value ? copy.common.yes : copy.common.no;
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  return copy.common.emptyValue;
}

function stringValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function formattedDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : formatDateTime(date);
}

function recordHeadline(record: RecordListItem, fields: readonly DocumentField[]): string {
  for (const field of fields) {
    const value = record.data[field.key];
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return displayValue(value);
    }
  }
  return formattedDate(record.createdAt);
}

function RecordFieldInput({
  baseId,
  field,
  initialValue,
  error,
  disabled,
}: {
  baseId: string;
  field: DocumentField;
  initialValue: unknown;
  error?: string;
  disabled: boolean;
}) {
  const id = `${baseId}-field-${field.key}`;
  const name = fieldInputName(field.key);
  const value = stringValue(initialValue);

  if (field.type === 'checkbox') {
    return (
      <Field id={id} label={field.label} help={field.help} error={error} required={field.required}>
        <Checkbox
          id={id}
          name={name}
          defaultChecked={Boolean(initialValue)}
          disabled={disabled}
        />
      </Field>
    );
  }

  if (field.type === 'select') {
    return (
      <Field id={id} label={field.label} help={field.help} error={error} required={field.required}>
        <Select id={id} name={name} defaultValue={value} disabled={disabled}>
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

  if (field.type === 'longText') {
    return (
      <Field id={id} label={field.label} help={field.help} error={error} required={field.required}>
        <Textarea
          id={id}
          name={name}
          defaultValue={value}
          rows={4}
          disabled={disabled}
        />
      </Field>
    );
  }

  const inputType =
    field.type === 'email'
      ? 'email'
      : field.type === 'number'
        ? 'number'
        : field.type === 'date'
          ? 'date'
          : 'text';

  return (
    <Field id={id} label={field.label} help={field.help} error={error} required={field.required}>
      <Input
        id={id}
        name={name}
        type={inputType}
        step={field.type === 'number' ? 'any' : undefined}
        defaultValue={value}
        disabled={disabled}
      />
    </Field>
  );
}

export function RecordsManager({
  appId,
  collection,
  records,
  total,
  query,
}: RecordsManagerProps) {
  const router = useRouter();
  const baseId = useId();
  const formId = `${baseId}-form`;

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RecordListItem | null>(null);
  const [detailRecord, setDetailRecord] = useState<RecordListItem | null>(null);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const initialData = editingRecord?.data ?? {};

  const openCreate = () => {
    setEditingRecord(null);
    setFieldErrors({});
    setFormError(null);
    setPending(false);
    setFormOpen(true);
  };

  const openEdit = (record: RecordListItem) => {
    setDetailRecord(null);
    setConfirmDelete(false);
    setDetailError(null);
    setEditingRecord(record);
    setFieldErrors({});
    setFormError(null);
    setPending(false);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (pending) return;
    setFormOpen(false);
    setEditingRecord(null);
    setFieldErrors({});
    setFormError(null);
  };

  const closeDetail = () => {
    if (pendingDelete) return;
    setDetailRecord(null);
    setConfirmDelete(false);
    setDetailError(null);
  };

  const redirectToLogin = () => {
    const next = `${window.location.pathname}${window.location.search}`;
    router.replace(`/login?next=${encodeURIComponent(next)}`);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const raw = readFieldFormData(collection.fields, formData);
    const clientValidation = validateFieldValues(collection.fields, raw);
    if (!clientValidation.ok) {
      setFieldErrors(clientValidation.fieldErrors);
      setFormError(null);
      return;
    }

    formData.set('appId', appId);
    formData.set('collectionKey', collection.key);
    if (editingRecord) formData.set('recordId', editingRecord.id);

    setPending(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const result = editingRecord
        ? await updateRecordAction(formData)
        : await createRecordAction(formData);
      if (result.ok) {
        setFormOpen(false);
        setEditingRecord(null);
        router.refresh();
      } else if (result.code === 'VALIDATION') {
        setFieldErrors(result.fieldErrors ?? {});
        if (!result.fieldErrors || Object.keys(result.fieldErrors).length === 0) {
          setFormError(copy.records.fieldRequired);
        }
      } else if (result.code === 'UNAUTHENTICATED') {
        redirectToLogin();
      } else if (result.code === 'APP_QUOTA') {
        setFormError(copy.records.quotaApp);
      } else if (result.code === 'ACCOUNT_QUOTA') {
        setFormError(copy.records.quotaAccount);
      } else {
        setFormError(actionErrorMessage(result.code));
      }
    } catch {
      setFormError(actionErrorMessage('INTERNAL'));
    } finally {
      setPending(false);
    }
  };

  const handleDelete = async () => {
    if (!detailRecord || pendingDelete) return;
    setPendingDelete(true);
    setDetailError(null);
    try {
      const formData = new FormData();
      formData.set('appId', appId);
      formData.set('recordId', detailRecord.id);
      const result = await deleteRecordAction(formData);
      if (result.ok) {
        setDetailRecord(null);
        setConfirmDelete(false);
        router.refresh();
      } else if (result.code === 'UNAUTHENTICATED') {
        redirectToLogin();
      } else {
        setDetailError(actionErrorMessage(result.code));
      }
    } catch {
      setDetailError(actionErrorMessage('INTERNAL'));
    } finally {
      setPendingDelete(false);
    }
  };

  const emptyTitle = query ? copy.records.noSearchTitle : copy.records.emptyTitle;
  const emptyBody = query ? copy.records.noSearchBody : copy.records.emptyBody;

  return (
    <div className={styles.manager}>
      <div className={styles.managerBar}>
        <p className={styles.total}>{interpolate(copy.records.totalLabel, { count: total })}</p>
        <Button onClick={openCreate}>
          <PlusIcon />
          <span>{copy.records.add}</span>
        </Button>
      </div>

      {records.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyBody} />
      ) : (
        <>
          <div className={styles.desktopTable}>
            <Table
              label={interpolate(copy.records.tableLabel, { collection: collection.name })}
            >
              <thead>
                <tr>
                  {collection.fields.map((field) => (
                    <th key={field.key} scope="col">
                      {field.label}
                    </th>
                  ))}
                  <th scope="col">{copy.records.createdColumn}</th>
                  <th scope="col">{copy.records.actionsColumn}</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    {collection.fields.map((field) => (
                      <td key={field.key}>{displayValue(record.data[field.key])}</td>
                    ))}
                    <td>
                      <time dateTime={record.createdAt}>{formattedDate(record.createdAt)}</time>
                    </td>
                    <td>
                      <Button
                        variant="secondary"
                        className={styles.rowAction}
                        onClick={() => {
                          setConfirmDelete(false);
                          setDetailError(null);
                          setDetailRecord(record);
                        }}
                      >
                        {copy.records.detail}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>

          <ul
            className={styles.mobileList}
            aria-label={interpolate(copy.records.listLabel, { collection: collection.name })}
          >
            {records.map((record) => (
              <li key={record.id} className={styles.mobileItem}>
                <div className={styles.mobileItemTop}>
                  <p className={styles.mobileTitle}>
                    {recordHeadline(record, collection.fields)}
                  </p>
                  <Button
                    variant="secondary"
                    className={styles.rowAction}
                    onClick={() => {
                      setConfirmDelete(false);
                      setDetailError(null);
                      setDetailRecord(record);
                    }}
                  >
                    {copy.records.detail}
                  </Button>
                </div>
                <dl className={styles.mobileDetails}>
                  {collection.fields.slice(1).map((field) => (
                    <div key={field.key} className={styles.detailRow}>
                      <dt>{field.label}</dt>
                      <dd>{displayValue(record.data[field.key])}</dd>
                    </div>
                  ))}
                  <div className={styles.detailRow}>
                    <dt>{copy.records.createdColumn}</dt>
                    <dd>
                      <time dateTime={record.createdAt}>{formattedDate(record.createdAt)}</time>
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      <Sheet
        open={formOpen}
        onClose={closeForm}
        title={editingRecord ? copy.records.editTitle : copy.records.addTitle}
        side="right"
        footer={
          formOpen ? (
            <>
              <Button variant="secondary" onClick={closeForm} disabled={pending}>
                {copy.records.cancel}
              </Button>
              <Button type="submit" form={formId} loading={pending} disabled={pending}>
                {copy.records.save}
              </Button>
            </>
          ) : null
        }
      >
        {formOpen ? (
          <form
            key={editingRecord?.id ?? 'new'}
            id={formId}
            className={styles.form}
            noValidate
            onSubmit={(event) => {
              void handleSubmit(event);
            }}
          >
            {formError ? (
              <p className={styles.formError} role="alert">
                {formError}
              </p>
            ) : null}
            {collection.fields.map((field) => (
              <RecordFieldInput
                key={field.key}
                baseId={baseId}
                field={field}
                initialValue={initialData[field.key]}
                error={fieldErrors[field.key]}
                disabled={pending}
              />
            ))}
          </form>
        ) : null}
      </Sheet>

      <Sheet
        open={detailRecord !== null}
        onClose={closeDetail}
        title={copy.records.detailTitle}
        side="right"
        footer={
          detailRecord ? (
            <>
              <Button variant="secondary" onClick={closeDetail} disabled={pendingDelete}>
                {copy.records.close}
              </Button>
              <Button
                variant="secondary"
                onClick={() => openEdit(detailRecord)}
                disabled={pendingDelete}
              >
                {copy.records.edit}
              </Button>
              <Button
                variant="destructive"
                onClick={() => setConfirmDelete(true)}
                disabled={pendingDelete}
              >
                {copy.records.delete}
              </Button>
            </>
          ) : null
        }
      >
        {detailRecord ? (
          <div className={styles.detail}>
            <dl className={styles.detailList}>
              {collection.fields.map((field) => (
                <div key={field.key} className={styles.detailRow}>
                  <dt>{field.label}</dt>
                  <dd>{displayValue(detailRecord.data[field.key])}</dd>
                </div>
              ))}
              <div className={styles.detailRow}>
                <dt>{copy.records.createdColumn}</dt>
                <dd>
                  <time dateTime={detailRecord.createdAt}>
                    {formattedDate(detailRecord.createdAt)}
                  </time>
                </dd>
              </div>
            </dl>

            {confirmDelete ? (
              <div className={styles.confirmBox} role="group">
                <p className={styles.confirmText}>{copy.records.deleteConfirm}</p>
                <div className={styles.confirmActions}>
                  <Button
                    variant="destructive"
                    loading={pendingDelete}
                    onClick={() => void handleDelete()}
                  >
                    {copy.records.confirmDelete}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setConfirmDelete(false)}
                    disabled={pendingDelete}
                  >
                    {copy.records.cancel}
                  </Button>
                </div>
              </div>
            ) : null}

            {detailError ? (
              <p className={styles.formError} role="alert">
                {detailError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
