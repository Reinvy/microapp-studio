'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog.client';
import { copy, interpolate } from '@/lib/copy';
import type { AppDocumentV2, Collection, Field, FieldType } from '@/modules/apps/document';
import { FIELD_TYPES } from '@/modules/apps/document';
import { MAX_COLLECTIONS_V2, MAX_FIELDS_PER_COLLECTION_V2 } from '@/modules/apps/node-schema';
import {
  addCollectionCommand,
  addFieldToCollectionCommand,
  addPublicSampleCollectionCommand,
  deleteCollectionCommand,
  deleteFieldCommand,
  updateCollectionCommand,
  updateFieldCommand,
} from '@/modules/canvas/commands';
import {
  countCollectionReferences,
  countFieldReferences,
  reorderFieldInCollection,
} from './collection-helpers';
import {
  BufferedTextField,
  CheckboxField,
  SelectField,
} from './InspectorControls';
import styles from './panels.module.css';

export interface CollectionsManagerProps {
  document: AppDocumentV2;
  onApplyDocument: (nextDoc: AppDocumentV2, options?: { label?: string; coalesceKey?: string }) => void;
  onInsertFieldOnCanvas: (field: Field, collectionKey: string) => void;
}

export function CollectionsManager({
  document,
  onApplyDocument,
  onInsertFieldOnCanvas,
}: CollectionsManagerProps) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [newFieldType, setNewFieldType] = useState<FieldType>('text');
  const [fieldToDelete, setFieldToDelete] = useState<{ collection: Collection; field: Field } | null>(null);
  const [confirmDeleteCol, setConfirmDeleteCol] = useState<Collection | null>(null);

  const openCollection = document.collections.find((c) => c.key === openKey) ?? null;

  const addCollection = (publicSample: boolean) => {
    if (document.collections.length >= MAX_COLLECTIONS_V2) return;
    const res = publicSample
      ? addPublicSampleCollectionCommand(document)
      : addCollectionCommand(document);
    onApplyDocument(res.document, { label: copy.canvas.dataPanel.addCollection });
    setOpenKey(res.collection.key);
  };

  const addField = () => {
    if (!openCollection || openCollection.fields.length >= MAX_FIELDS_PER_COLLECTION_V2) return;
    const res = addFieldToCollectionCommand(
      document,
      openCollection.key,
      newFieldType,
      copy.editor.collections.fieldTypes[newFieldType],
    );
    onApplyDocument(res.document, { label: copy.canvas.dataPanel.addField });
  };

  const fieldRefs = fieldToDelete
    ? countFieldReferences(document, fieldToDelete.collection, fieldToDelete.field.key)
    : 0;
  const colRefs = confirmDeleteCol
    ? countCollectionReferences(document, confirmDeleteCol.key)
    : 0;

  return (
    <div className={styles.panelRoot} data-testid="collections-panel">
      <div className={styles.panelScroll}>
        <p className={styles.hint}>{copy.canvas.dataPanel.intro}</p>
        {openCollection ? (
          <CollectionDetail
            document={document}
            collection={openCollection}
            newFieldType={newFieldType}
            onNewFieldTypeChange={setNewFieldType}
            onBack={() => setOpenKey(null)}
            onApplyDocument={onApplyDocument}
            onAddField={addField}
            onInsertField={(field) => onInsertFieldOnCanvas(field, openCollection.key)}
            onRequestDeleteField={(field) => setFieldToDelete({ collection: openCollection, field })}
            onRequestDeleteCollection={() => setConfirmDeleteCol(openCollection)}
          />
        ) : (
          <>
            <div className={styles.stackSm}>
              <Button fullWidth onClick={() => addCollection(false)} disabled={document.collections.length >= MAX_COLLECTIONS_V2}>
                <span className={styles.row}>
                  <Plus size={14} aria-hidden="true" />
                  {copy.canvas.dataPanel.addCollection}
                </span>
              </Button>
              <Button
                variant="secondary"
                fullWidth
                onClick={() => addCollection(true)}
                disabled={document.collections.length >= MAX_COLLECTIONS_V2}
              >
                {copy.canvas.dataPanel.addPublicSample}
              </Button>
              <p className={styles.hint}>{copy.canvas.dataPanel.addPublicSampleHint}</p>
              {document.collections.length >= MAX_COLLECTIONS_V2 ? (
                <p className={styles.warningBox}>{copy.canvas.dataPanel.collectionLimitLabel}</p>
              ) : null}
            </div>

            {document.collections.length === 0 ? (
              <div className={styles.infoBox}>{copy.editor.collections.noCollections}</div>
            ) : (
              <div className={styles.stackSm}>
                {document.collections.map((col) => (
                  <button
                    key={col.key}
                    type="button"
                    className={styles.card}
                    aria-label={interpolate(copy.canvas.dataPanel.openCollectionLabel, { name: col.name })}
                    onClick={() => setOpenKey(col.key)}
                  >
                    <span className={styles.rowBetween}>
                      <span className={styles.cardTitle}>{col.name}</span>
                      <span className={`${styles.badge} ${col.publicRead ? '' : styles.badgeNeutral}`}>
                        {col.publicRead ? copy.canvas.dataPanel.publicBadge : copy.canvas.dataPanel.privateBadge}
                      </span>
                    </span>
                    <span className={styles.rowBetween}>
                      <span className={styles.hint}>
                        {interpolate(copy.canvas.dataPanel.fieldsCountLabel, { count: col.fields.length })}
                      </span>
                      <ChevronLeft size={14} style={{ transform: 'rotate(180deg)' }} aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <Dialog
        open={confirmDeleteCol !== null}
        onClose={() => setConfirmDeleteCol(null)}
        title={
          confirmDeleteCol
            ? interpolate(copy.canvas.dataPanel.deleteCollectionConfirmTitle, {
                name: confirmDeleteCol.name,
              })
            : copy.canvas.dataPanel.deleteCollectionConfirmTitle
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDeleteCol(null)}>
              {copy.common.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (confirmDeleteCol) {
                  onApplyDocument(
                    deleteCollectionCommand(document, confirmDeleteCol.key),
                    { label: copy.canvas.dataPanel.deleteCollectionConfirmTitle },
                  );
                }
                setConfirmDeleteCol(null);
              }}
            >
              {copy.canvas.dataPanel.confirmDelete}
            </Button>
          </>
        }
      >
        {confirmDeleteCol ? (
          <p className={styles.warningBox}>
            {interpolate(copy.canvas.dataPanel.deleteCollectionImpact, { count: colRefs })}
          </p>
        ) : null}
      </Dialog>

      <Dialog
        open={fieldToDelete !== null}
        onClose={() => setFieldToDelete(null)}
        title={
          fieldToDelete
            ? interpolate(copy.canvas.dataPanel.deleteFieldConfirmTitle, {
                name: fieldToDelete.field.label,
              })
            : copy.canvas.dataPanel.deleteFieldConfirmTitle
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setFieldToDelete(null)}>
              {copy.common.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (fieldToDelete) {
                  onApplyDocument(
                    deleteFieldCommand(
                      document,
                      fieldToDelete.collection.key,
                      fieldToDelete.field.key,
                    ),
                    { label: copy.canvas.dataPanel.deleteFieldConfirmTitle },
                  );
                }
                setFieldToDelete(null);
              }}
            >
              {copy.canvas.dataPanel.confirmDelete}
            </Button>
          </>
        }
      >
        {fieldToDelete ? (
          <p className={styles.warningBox}>
            {interpolate(copy.canvas.dataPanel.deleteFieldImpact, { count: fieldRefs })}
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}

function CollectionDetail({
  document,
  collection,
  newFieldType,
  onNewFieldTypeChange,
  onBack,
  onApplyDocument,
  onAddField,
  onInsertField,
  onRequestDeleteField,
  onRequestDeleteCollection,
}: {
  document: AppDocumentV2;
  collection: Collection;
  newFieldType: FieldType;
  onNewFieldTypeChange: (type: FieldType) => void;
  onBack: () => void;
  onApplyDocument: (doc: AppDocumentV2, opts?: { label?: string; coalesceKey?: string }) => void;
  onAddField: () => void;
  onInsertField: (field: Field) => void;
  onRequestDeleteField: (field: Field) => void;
  onRequestDeleteCollection: () => void;
}) {
  return (
    <div className={styles.stack}>
      <div className={styles.rowBetween}>
        <Button variant="ghost" onClick={onBack}>
          <span className={styles.row}>
            <ChevronLeft size={14} aria-hidden="true" />
            {copy.canvas.dataPanel.backToCollections}
          </span>
        </Button>
        <span className={`${styles.badge} ${collection.publicRead ? '' : styles.badgeNeutral}`}>
          {collection.publicRead ? copy.canvas.dataPanel.publicBadge : copy.canvas.dataPanel.privateBadge}
        </span>
      </div>

      <BufferedTextField
        label={copy.canvas.dataPanel.collectionNameLabel}
        value={collection.name}
        maxLength={60}
        validate={(v) => v.trim().length >= 1 && v.length <= 60}
        invalidMessage={copy.canvas.dataPanel.nameInvalidHint}
        onCommit={(name) => {
          onApplyDocument(updateCollectionCommand(document, collection.key, { name: name.trim() }), {
            coalesceKey: `collection:${collection.key}:name`,
          });
        }}
      />
      <p className={styles.hint}>
        {copy.canvas.dataPanel.collectionKeyLabel}: <code>{collection.key}</code>
      </p>

      <CheckboxField
        label={copy.canvas.dataPanel.publicReadLabel}
        checked={collection.publicRead}
        onChange={(publicRead) => {
          onApplyDocument(
            updateCollectionCommand(document, collection.key, { publicRead }),
            { label: copy.canvas.dataPanel.publicReadLabel },
          );
        }}
      />
      {collection.publicRead ? (
        <p className={styles.warningBox}>{copy.canvas.dataPanel.publicReadWarningOn}</p>
      ) : null}

      <div className={styles.card}>
        <div className={styles.grid2}>
          <SelectField
            label={copy.canvas.dataPanel.fieldType}
            value={newFieldType}
            onChange={(value) => onNewFieldTypeChange(value as FieldType)}
            options={FIELD_TYPES.map((type) => ({
              value: type,
              label: copy.editor.collections.fieldTypes[type],
            }))}
          />
          <div className={styles.field}>
            <span className={styles.labelMuted}>&nbsp;</span>
            <Button onClick={onAddField} disabled={collection.fields.length >= MAX_FIELDS_PER_COLLECTION_V2}>
              {copy.canvas.dataPanel.addField}
            </Button>
          </div>
        </div>
        {collection.fields.length >= MAX_FIELDS_PER_COLLECTION_V2 ? (
          <p className={styles.hint}>{copy.canvas.dataPanel.fieldLimitLabel}</p>
        ) : null}
      </div>

      {collection.fields.length === 0 ? (
        <p className={styles.hint}>{copy.canvas.dataPanel.noFieldsNotice}</p>
      ) : null}

      <div className={styles.stackSm}>
        {collection.fields.map((field, index) => (
          <div key={field.key} className={styles.card}>
            <div className={styles.rowBetween}>
              <span className={styles.label}>
                {field.label} <code className={styles.labelMuted}>({field.key})</code>
              </span>
              <div className={styles.rowNowrap}>
                <button
                  type="button"
                  className={styles.iconBtnSm}
                  aria-label={interpolate(copy.editor.collections.moveFieldUp, { label: field.label })}
                  disabled={index === 0}
                  onClick={() =>
                    onApplyDocument(
                      reorderFieldInCollection(document, collection.key, field.key, 'up'),
                      { label: copy.canvas.dataPanel.addField },
                    )
                  }
                >
                  <ChevronUp size={14} />
                </button>
                <button
                  type="button"
                  className={styles.iconBtnSm}
                  aria-label={interpolate(copy.editor.collections.moveFieldDown, { label: field.label })}
                  disabled={index === collection.fields.length - 1}
                  onClick={() =>
                    onApplyDocument(
                      reorderFieldInCollection(document, collection.key, field.key, 'down'),
                      { label: copy.canvas.dataPanel.addField },
                    )
                  }
                >
                  <ChevronDown size={14} />
                </button>
                <button
                  type="button"
                  className={styles.iconBtnSm}
                  aria-label={interpolate(copy.editor.collections.deleteField, { label: field.label })}
                  onClick={() => onRequestDeleteField(field)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <BufferedTextField
              label={copy.canvas.dataPanel.fieldLabelLabel}
              value={field.label}
              maxLength={80}
              validate={(v) => v.trim().length >= 1 && v.length <= 80}
              invalidMessage={copy.canvas.dataPanel.labelInvalidHint}
              onCommit={(label) => {
                onApplyDocument(
                  updateFieldCommand(document, collection.key, field.key, { label: label.trim() }),
                  { coalesceKey: `field:${field.key}:label` },
                );
              }}
            />

            <SelectField
              label={copy.canvas.dataPanel.fieldType}
              value={field.type}
              onChange={(type) => {
                onApplyDocument(
                  updateFieldCommand(document, collection.key, field.key, {
                    type: type as FieldType,
                  }),
                  { label: copy.canvas.dataPanel.fieldType },
                );
              }}
              options={FIELD_TYPES.map((type) => ({
                value: type,
                label: copy.editor.collections.fieldTypes[type],
              }))}
            />

            <CheckboxField
              label={copy.canvas.dataPanel.fieldRequiredLabel}
              checked={field.required}
              onChange={(required) => {
                onApplyDocument(
                  updateFieldCommand(document, collection.key, field.key, { required }),
                  { label: copy.canvas.dataPanel.fieldRequiredLabel },
                );
              }}
            />

            <Button variant="secondary" fullWidth onClick={() => onInsertField(field)}>
              {interpolate(copy.canvas.dataPanel.insertFieldOnCanvas, { name: field.label })}
            </Button>

            <details className={styles.details}>
              <summary className={styles.detailsSummary}>
                {copy.canvas.dataPanel.fieldDetailsLabel}
              </summary>
              <div className={styles.detailsBody}>
                <BufferedTextField
                  label={copy.canvas.dataPanel.placeholderInputLabel}
                  value={field.placeholder ?? ''}
                  maxLength={140}
                  validate={(v) => v.length <= 140}
                  invalidMessage={copy.editor.inspector.tooLong}
                  onCommit={(placeholder) => {
                    onApplyDocument(
                      updateFieldCommand(document, collection.key, field.key, { placeholder }),
                      { coalesceKey: `field:${field.key}:ph` },
                    );
                  }}
                />
                <BufferedTextField
                  label={copy.canvas.dataPanel.fieldHelpLabel}
                  value={field.help ?? ''}
                  maxLength={160}
                  validate={(v) => v.length <= 160}
                  invalidMessage={copy.editor.inspector.tooLong}
                  onCommit={(help) => {
                    onApplyDocument(
                      updateFieldCommand(document, collection.key, field.key, { help }),
                      { coalesceKey: `field:${field.key}:help` },
                    );
                  }}
                />

                {field.type === 'select' ? (
                  <OptionsEditor
                    key={`${collection.key}:${field.key}:options`}
                    value={field.options ?? []}
                    onChange={(options) => {
                      onApplyDocument(
                        updateFieldCommand(document, collection.key, field.key, { options }),
                        { coalesceKey: `field:${field.key}:options` },
                      );
                    }}
                  />
                ) : null}

                {field.type === 'text' || field.type === 'longText' || field.type === 'email' ? (
                  <div className={styles.grid2}>
                    <OptionalIntField
                      label={copy.canvas.dataPanel.minLengthLabel}
                      value={field.minLength}
                      min={0}
                      max={5000}
                      onCommit={(minLength) => {
                        if (
                          minLength !== undefined &&
                          field.maxLength !== undefined &&
                          minLength > field.maxLength
                        ) {
                          return;
                        }
                        onApplyDocument(
                          updateFieldCommand(document, collection.key, field.key, { minLength }),
                          { coalesceKey: `field:${field.key}:minLen` },
                        );
                      }}
                    />
                    <OptionalIntField
                      label={copy.canvas.dataPanel.maxLengthLabel}
                      value={field.maxLength}
                      min={1}
                      max={5000}
                      onCommit={(maxLength) => {
                        if (
                          maxLength !== undefined &&
                          field.minLength !== undefined &&
                          field.minLength > maxLength
                        ) {
                          return;
                        }
                        onApplyDocument(
                          updateFieldCommand(document, collection.key, field.key, { maxLength }),
                          { coalesceKey: `field:${field.key}:maxLen` },
                        );
                      }}
                    />
                  </div>
                ) : null}

                {field.type === 'number' ? (
                  <div className={styles.grid2}>
                    <OptionalNumberField
                      label={copy.canvas.dataPanel.minValueLabel}
                      value={field.min}
                      onCommit={(min) => {
                        if (min !== undefined && field.max !== undefined && min > field.max) return;
                        onApplyDocument(
                          updateFieldCommand(document, collection.key, field.key, { min }),
                          { coalesceKey: `field:${field.key}:min` },
                        );
                      }}
                    />
                    <OptionalNumberField
                      label={copy.canvas.dataPanel.maxValueLabel}
                      value={field.max}
                      onCommit={(max) => {
                        if (max !== undefined && field.min !== undefined && field.min > max) return;
                        onApplyDocument(
                          updateFieldCommand(document, collection.key, field.key, { max }),
                          { coalesceKey: `field:${field.key}:max` },
                        );
                      }}
                    />
                  </div>
                ) : null}

                {field.type === 'text' ? (
                  <CheckboxField
                    label={copy.canvas.dataPanel.phoneFormatLabel}
                    checked={field.format === 'phone'}
                    onChange={(checked) => {
                      onApplyDocument(
                        updateFieldCommand(document, collection.key, field.key, {
                          format: checked ? 'phone' : 'none',
                        }),
                        { label: copy.canvas.dataPanel.phoneFormatLabel },
                      );
                    }}
                  />
                ) : null}
              </div>
            </details>
          </div>
        ))}
      </div>

      <Button variant="destructive" fullWidth onClick={onRequestDeleteCollection}>
        <span className={styles.row}>
          <Trash2 size={14} aria-hidden="true" />
          {copy.editor.collections.deleteCollection}
        </span>
      </Button>
    </div>
  );
}

function OptionsEditor({
  value,
  onChange,
}: {
  value: string[];
  onChange: (options: string[]) => void;
}) {
  const committed = value.join('\n');
  const [draftState, setDraftState] = useState<{ base: string; value: string }>({
    base: committed,
    value: committed,
  });
  const raw = draftState.base === committed ? draftState.value : committed;

  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const unique = new Set(lines);
  const invalid =
    lines.length < 1 ||
    lines.length > 50 ||
    lines.some((line) => line.length > 60) ||
    unique.size !== lines.length;

  return (
    <div className={styles.field}>
      <label className={styles.label}>
        <span>{copy.canvas.dataPanel.optionsLabel}</span>
        <textarea
          className={`${styles.textarea} ${invalid ? styles.inputInvalid : ''}`}
          rows={4}
          value={raw}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            const next = event.target.value;
            setDraftState({ base: committed, value: next });
            const nextLines = next
              .split('\n')
              .map((line) => line.trim())
              .filter((line) => line.length > 0);
            const nextSet = new Set(nextLines);
            if (
              nextLines.length >= 1 &&
              nextLines.length <= 50 &&
              nextLines.every((l) => l.length >= 1 && l.length <= 60) &&
              nextSet.size === nextLines.length
            ) {
              onChange(nextLines);
            }
          }}
          onBlur={() => {
            if (!invalid) {
              setDraftState({ base: committed, value: value.join('\n') });
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setDraftState({ base: committed, value: committed });
            }
          }}
        />
      </label>
      {invalid ? <p className={styles.error}>{copy.canvas.dataPanel.optionsInvalidHint}</p> : null}
    </div>
  );
}

function OptionalIntField({
  label,
  value,
  min,
  max,
  onCommit,
}: {
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  onCommit: (value: number | undefined) => void;
}) {
  return (
    <div className={styles.field}>
      <label className={styles.labelMuted}>
        {label}
        <input
          type="number"
          className={styles.input}
          min={min}
          max={max}
          value={value ?? ''}
          onChange={(event) => {
            const raw = event.target.value;
            if (raw === '') {
              onCommit(undefined);
              return;
            }
            const n = Number(raw);
            if (Number.isInteger(n) && n >= min && n <= max) onCommit(n);
          }}
        />
      </label>
    </div>
  );
}

function OptionalNumberField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number | undefined;
  onCommit: (value: number | undefined) => void;
}) {
  const committed = value !== undefined ? String(value) : '';
  const [draftState, setDraftState] = useState<{ base: string; value: string }>({
    base: committed,
    value: committed,
  });
  const draft = draftState.base === committed ? draftState.value : committed;
  return (
    <div className={styles.field}>
      <label className={styles.labelMuted}>
        {label}
        <input
          type="number"
          className={styles.input}
          value={draft}
          onBlur={() => setDraftState({ base: committed, value: committed })}
          onChange={(event) => {
            const raw = event.target.value;
            setDraftState({ base: committed, value: raw });
            if (raw.trim() === '') onCommit(undefined);
            else {
              const n = Number(raw);
              if (Number.isFinite(n)) onCommit(n);
            }
          }}
        />
      </label>
    </div>
  );
}
