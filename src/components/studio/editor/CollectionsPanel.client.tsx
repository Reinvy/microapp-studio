'use client';

import { useId, useState } from 'react';
import { Button, IconButton } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { copy, interpolate } from '@/lib/copy';
import {
  FIELD_TYPES,
  MAX_FIELDS_PER_COLLECTION,
} from '@/modules/apps/document';
import type {
  AppDocumentV1,
  Collection,
  Field as AppField,
  FieldType,
} from '@/modules/apps/document';
import * as ops from '@/modules/apps/editor-ops';
import {
  CheckboxRow,
  OptionsControl,
  TextControl,
} from './EditorControls.client';
import styles from './CollectionsPanel.module.css';

export interface CollectionsPanelProps {
  document: AppDocumentV1;
  onApply: (document: AppDocumentV1) => void;
}

type ConfirmTarget =
  | { kind: 'collection'; collectionKey: string }
  | { kind: 'field'; collectionKey: string; fieldKey: string }
  | null;

function updateHelp(field: AppField, help: string): AppField {
  const next = { ...field };
  if (help.length === 0) {
    delete next.help;
  } else {
    next.help = help;
  }
  return next;
}

export function CollectionsPanel({ document, onApply }: CollectionsPanelProps) {
  const baseId = useId();
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);

  const handleAddCollection = () => {
    const added = ops.addCollection(document);
    onApply(added.document);
  };

  const isCollectionConfirming = (key: string): boolean =>
    confirmTarget?.kind === 'collection' && confirmTarget.collectionKey === key;

  const isFieldConfirming = (collectionKey: string, fieldKey: string): boolean =>
    confirmTarget?.kind === 'field' &&
    confirmTarget.collectionKey === collectionKey &&
    confirmTarget.fieldKey === fieldKey;

  return (
    <div className={styles.panel}>
      <Button variant="secondary" fullWidth onClick={handleAddCollection}>
        <PlusIcon />
        <span>{copy.editor.collections.addCollection}</span>
      </Button>

      {document.collections.length === 0 ? (
        <p className={styles.emptyText}>{copy.editor.collections.noCollections}</p>
      ) : null}

      {document.collections.map((collection) => (
        <CollectionSection
          key={collection.key}
          baseId={`${baseId}-${collection.key}`}
          collection={collection}
          document={document}
          onApply={onApply}
          setConfirmTarget={setConfirmTarget}
          isCollectionConfirming={isCollectionConfirming(collection.key)}
          isFieldConfirming={(fieldKey) => isFieldConfirming(collection.key, fieldKey)}
        />
      ))}
    </div>
  );
}

interface CollectionSectionProps {
  baseId: string;
  collection: Collection;
  document: AppDocumentV1;
  onApply: (document: AppDocumentV1) => void;
  setConfirmTarget: (target: ConfirmTarget) => void;
  isCollectionConfirming: boolean;
  isFieldConfirming: (fieldKey: string) => boolean;
}

function CollectionSection({
  baseId,
  collection,
  document,
  onApply,
  setConfirmTarget,
  isCollectionConfirming,
  isFieldConfirming,
}: CollectionSectionProps) {
  const headingId = `${baseId}-heading`;
  const fieldLimitId = `${baseId}-field-limit`;
  const lastFieldId = `${baseId}-last-field`;
  const fieldsAtMax = collection.fields.length >= MAX_FIELDS_PER_COLLECTION;
  const fieldsAtMin = collection.fields.length <= 1;
  const collectionRefs = ops.countCollectionReferences(document, collection.key);

  const handleAddField = () => {
    const added = ops.addField(document, collection.key);
    if (added) onApply(added.document);
  };

  const handleDeleteCollection = () => {
    onApply(ops.deleteCollection(document, collection.key));
    setConfirmTarget(null);
  };

  return (
    <section className={styles.collectionSection} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.srOnly}>
        {collection.name}
      </h3>

      <p className={styles.metaLine}>
        <span>{copy.editor.collections.collectionKey}:</span> <code>{collection.key}</code>
      </p>

      <TextControl
        id={`${baseId}-name`}
        label={copy.editor.collections.collectionName}
        value={collection.name}
        maxLength={60}
        required
        onCommit={(name) =>
          onApply(ops.updateCollection(document, collection.key, { name }))
        }
      />

      <CheckboxRow
        label={copy.editor.collections.publicRead}
        checked={collection.publicRead}
        onChange={(publicRead) =>
          onApply(ops.updateCollection(document, collection.key, { publicRead }))
        }
      />
      {collection.publicRead ? (
        <p className={styles.warningText}>{copy.editor.collections.publicReadWarningOn}</p>
      ) : null}

      {collectionRefs > 0 ? (
        <p className={styles.warningText}>
          {interpolate(copy.editor.collections.referenceWarning, { count: collectionRefs })}
        </p>
      ) : null}

      <div className={styles.collectionActions}>
        <Button
          variant="ghost"
          onClick={() => setConfirmTarget({ kind: 'collection', collectionKey: collection.key })}
        >
          <TrashIcon />
          <span>{copy.editor.collections.deleteCollection}</span>
        </Button>
      </div>

      {isCollectionConfirming ? (
        <div className={styles.confirmRow} role="group">
          <p className={styles.confirmText}>
            {interpolate(copy.editor.collections.deleteConfirm, { name: collection.name })}
          </p>
          {collectionRefs > 0 ? (
            <p className={styles.warningText}>
              {interpolate(copy.editor.collections.referenceWarning, { count: collectionRefs })}
            </p>
          ) : null}
          <div className={styles.confirmActions}>
            <Button variant="destructive" onClick={handleDeleteCollection}>
              {copy.editor.collections.confirmDelete}
            </Button>
            <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
              {copy.editor.collections.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      <div className={styles.fieldsHeader}>
        <h4 className={styles.subHeading}>{copy.editor.collections.fieldsHeading}</h4>
        <Button
          variant="secondary"
          className={styles.smallButton}
          disabled={fieldsAtMax}
          aria-describedby={fieldsAtMax ? fieldLimitId : undefined}
          onClick={handleAddField}
        >
          <PlusIcon />
          <span>{copy.editor.collections.addField}</span>
        </Button>
      </div>
      {fieldsAtMax ? (
        <p id={fieldLimitId} className={styles.boundNotice}>
          {copy.editor.collections.fieldLimitReached}
        </p>
      ) : null}
      {fieldsAtMin ? (
        <p id={lastFieldId} className={styles.boundNotice}>
          {copy.editor.collections.lastFieldNotice}
        </p>
      ) : null}

      <div className={styles.fieldsList}>
        {collection.fields.map((field, index) => {
          const fieldBaseId = `${baseId}-field-${field.key}`;
          const fieldRefs = ops.countFieldReferences(document, collection.key, field.key);
          return (
            <div key={field.key} className={styles.fieldItem}>
              <div className={styles.fieldTop}>
                <p className={styles.metaLine}>
                  <span>{copy.editor.collections.fieldKey}:</span> <code>{field.key}</code>
                </p>
                <div className={styles.fieldActions}>
                  <IconButton
                    label={interpolate(copy.editor.collections.moveFieldUp, {
                      label: field.label,
                    })}
                    disabled={index === 0}
                    onClick={() =>
                      onApply(ops.moveField(document, collection.key, field.key, 'up'))
                    }
                  >
                    <ArrowUpIcon />
                  </IconButton>
                  <IconButton
                    label={interpolate(copy.editor.collections.moveFieldDown, {
                      label: field.label,
                    })}
                    disabled={index === collection.fields.length - 1}
                    onClick={() =>
                      onApply(ops.moveField(document, collection.key, field.key, 'down'))
                    }
                  >
                    <ArrowDownIcon />
                  </IconButton>
                  <IconButton
                    label={interpolate(copy.editor.collections.deleteField, {
                      label: field.label,
                    })}
                    disabled={fieldsAtMin}
                    aria-describedby={fieldsAtMin ? lastFieldId : undefined}
                    onClick={() =>
                      setConfirmTarget({
                        kind: 'field',
                        collectionKey: collection.key,
                        fieldKey: field.key,
                      })
                    }
                  >
                    <TrashIcon />
                  </IconButton>
                </div>
              </div>

              {isFieldConfirming(field.key) ? (
                <div className={styles.confirmRow} role="group">
                  <p className={styles.confirmText}>
                    {copy.editor.collections.deleteFieldConfirm}
                  </p>
                  {fieldRefs > 0 ? (
                    <p className={styles.warningText}>
                      {interpolate(copy.editor.collections.fieldReferenceWarning, {
                        count: fieldRefs,
                      })}
                    </p>
                  ) : null}
                  <div className={styles.confirmActions}>
                    <Button
                      variant="destructive"
                      onClick={() => {
                        onApply(ops.deleteField(document, collection.key, field.key));
                        setConfirmTarget(null);
                      }}
                    >
                      {copy.editor.collections.confirmDelete}
                    </Button>
                    <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
                      {copy.editor.collections.cancel}
                    </Button>
                  </div>
                </div>
              ) : null}

              <TextControl
                id={`${fieldBaseId}-label`}
                label={copy.editor.collections.fieldLabel}
                value={field.label}
                maxLength={80}
                required
                onCommit={(label) =>
                  onApply(
                    ops.updateField(document, collection.key, field.key, (current) => ({
                      ...current,
                      label,
                    })),
                  )
                }
              />

              <Field
                id={`${fieldBaseId}-type`}
                label={copy.editor.collections.fieldType}
                required
              >
                <Select
                  id={`${fieldBaseId}-type`}
                  value={field.type}
                  onChange={(event) => {
                    const nextType = FIELD_TYPES.find((type) => type === event.target.value);
                    if (!nextType) return;
                    onApply(
                      ops.updateField(document, collection.key, field.key, (current) =>
                        ops.changeFieldType(current, nextType as FieldType),
                      ),
                    );
                  }}
                >
                  {FIELD_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {copy.editor.collections.fieldTypes[type]}
                    </option>
                  ))}
                </Select>
              </Field>

              <CheckboxRow
                label={copy.editor.collections.fieldRequired}
                checked={field.required}
                onChange={(required) =>
                  onApply(
                    ops.updateField(document, collection.key, field.key, (current) => ({
                      ...current,
                      required,
                    })),
                  )
                }
              />

              <TextControl
                id={`${fieldBaseId}-help`}
                label={copy.editor.collections.fieldHelp}
                value={field.help ?? ''}
                maxLength={160}
                required={false}
                onCommit={(help) =>
                  onApply(
                    ops.updateField(document, collection.key, field.key, (current) =>
                      updateHelp(current, help),
                    ),
                  )
                }
              />

              {field.type === 'select' ? (
                <OptionsControl
                  id={`${fieldBaseId}-options`}
                  label={copy.editor.collections.fieldOptions}
                  value={field.options ?? []}
                  onCommit={(options) =>
                    onApply(
                      ops.updateField(document, collection.key, field.key, (current) => ({
                        ...current,
                        options,
                      })),
                    )
                  }
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
