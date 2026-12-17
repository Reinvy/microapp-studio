'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { TrashIcon } from '@/components/ui/icons';
import { copy, interpolate } from '@/lib/copy';
import {
  CALLOUT_TONES,
  PAGE_PATH_PATTERN,
  isAllowedLinkUrl,
} from '@/modules/apps/document';
import type {
  AppDocumentV1,
  Block,
  CalloutTone,
  FormBlock,
  LinkBlock,
  Page,
  RecordsBlock,
} from '@/modules/apps/document';
import type { EditorSelection } from '@/modules/apps/editor-state';
import * as ops from '@/modules/apps/editor-ops';
import { NumberControl, TextControl, blockTypeLabel } from './EditorControls.client';
import styles from './EditorInspector.module.css';

export interface EditorInspectorProps {
  document: AppDocumentV1;
  selection: EditorSelection;
  onApply: (document: AppDocumentV1, selection?: Partial<EditorSelection>) => void;
  onOpenCollections: () => void;
}

export function EditorInspector({
  document,
  selection,
  onApply,
  onOpenCollections,
}: EditorInspectorProps) {
  const page =
    document.pages.find((candidate) => candidate.id === selection.pageId) ??
    document.pages[0];
  if (!page) return null;
  const block =
    selection.blockId !== null
      ? page.blocks.find((candidate) => candidate.id === selection.blockId)
      : undefined;

  if (!block) {
    return (
      <PageInspector
        key={`page-${page.id}`}
        document={document}
        page={page}
        onApply={onApply}
      />
    );
  }

  return (
    <BlockInspector
      key={`block-${block.id}`}
      document={document}
      page={page}
      block={block}
      onApply={onApply}
      onOpenCollections={onOpenCollections}
    />
  );
}

interface PageInspectorProps {
  document: AppDocumentV1;
  page: Page;
  onApply: (document: AppDocumentV1, selection?: Partial<EditorSelection>) => void;
}

function PageInspector({ document, page, onApply }: PageInspectorProps) {
  const baseId = useId();
  const pathId = `${baseId}-path`;
  const widthId = `${baseId}-width`;
  const isFirst = document.pages[0]?.id === page.id;
  const otherPaths = document.pages
    .filter((candidate) => candidate.id !== page.id)
    .map((candidate) => candidate.path);

  return (
    <div className={styles.inspector}>
      <h2 className={styles.heading}>{copy.editor.inspector.pageHeading}</h2>

      <TextControl
        id={`${baseId}-title`}
        label={copy.editor.pages.titleLabel}
        value={page.title}
        maxLength={80}
        required
        onCommit={(title) => onApply(ops.updatePage(document, page.id, { title }))}
      />

      {isFirst ? (
        <Field
          id={pathId}
          label={copy.editor.pages.pathLabel}
          help={copy.editor.pages.pathFirstReadOnly}
        >
          <Input id={pathId} value="" readOnly />
        </Field>
      ) : (
        <TextControl
          id={pathId}
          label={copy.editor.pages.pathLabel}
          value={page.path}
          maxLength={40}
          required
          help={copy.editor.pages.pathHelp}
          validate={(value) => {
            if (!PAGE_PATH_PATTERN.test(value)) return copy.editor.pages.pathInvalid;
            if (otherPaths.includes(value)) return copy.editor.pages.pathDuplicate;
            return undefined;
          }}
          onCommit={(path) => onApply(ops.updatePage(document, page.id, { path }))}
        />
      )}

      <Field id={widthId} label={copy.editor.pages.widthLabel} required>
        <Select
          id={widthId}
          value={page.width}
          onChange={(event) => {
            const width = event.target.value === 'wide' ? 'wide' : 'narrow';
            onApply(ops.updatePage(document, page.id, { width }));
          }}
        >
          <option value="narrow">{copy.editor.pages.widthNarrow}</option>
          <option value="wide">{copy.editor.pages.widthWide}</option>
        </Select>
      </Field>
    </div>
  );
}

interface BlockInspectorProps {
  document: AppDocumentV1;
  page: Page;
  block: Block;
  onApply: (document: AppDocumentV1, selection?: Partial<EditorSelection>) => void;
  onOpenCollections: () => void;
}

function BlockInspector({
  document,
  page,
  block,
  onApply,
  onOpenCollections,
}: BlockInspectorProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className={styles.inspector}>
      <div>
        <h2 className={styles.heading}>{copy.editor.inspector.blockHeading}</h2>
        <p className={styles.typeLine}>
          {interpolate(copy.editor.inspector.blockType, {
            type: blockTypeLabel(block.type),
          })}
        </p>
      </div>

      <BlockFields
        document={document}
        page={page}
        block={block}
        onApply={onApply}
        onOpenCollections={onOpenCollections}
      />

      <div className={styles.deleteZone}>
        {confirmDelete ? (
          <div className={styles.confirmBox} role="group">
            <p className={styles.confirmText}>{copy.editor.blocks.deleteConfirm}</p>
            <div className={styles.confirmActions}>
              <Button
                variant="destructive"
                onClick={() =>
                  onApply(ops.deleteBlock(document, page.id, block.id), {
                    pageId: page.id,
                    blockId: null,
                  })
                }
              >
                {copy.editor.blocks.confirmDelete}
              </Button>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                {copy.editor.blocks.cancel}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmDelete(true)}>
            <TrashIcon />
            <span>{copy.editor.blocks.delete}</span>
          </Button>
        )}
      </div>
    </div>
  );
}

interface BlockFieldsProps {
  document: AppDocumentV1;
  page: Page;
  block: Block;
  onApply: (document: AppDocumentV1, selection?: Partial<EditorSelection>) => void;
  onOpenCollections: () => void;
}

function BlockFields({ document, page, block, onApply, onOpenCollections }: BlockFieldsProps) {
  const baseId = useId();
  const columnsMinId = `${baseId}-columns-min`;
  const columnsMaxId = `${baseId}-columns-max`;

  switch (block.type) {
    case 'heading':
      return (
        <>
          <TextControl
            id={`${baseId}-heading-text`}
            label={copy.editor.inspector.headingText}
            value={block.text}
            maxLength={140}
            required
            onCommit={(text) =>
              onApply(
                ops.updateBlock(document, page.id, block.id, (current) =>
                  current.type === 'heading' ? { ...current, text } : current,
                ),
              )
            }
          />
          <HeadingLevelField
            id={`${baseId}-heading-level`}
            value={block.level}
            onChange={(level) =>
              onApply(
                ops.updateBlock(document, page.id, block.id, (current) =>
                  current.type === 'heading' ? { ...current, level } : current,
                ),
              )
            }
          />
        </>
      );

    case 'text':
      return (
        <TextControl
          id={`${baseId}-text-body`}
          label={copy.editor.inspector.textBody}
          value={block.body}
          maxLength={2000}
          required
          multiline
          onCommit={(body) =>
            onApply(
              ops.updateBlock(document, page.id, block.id, (current) =>
                current.type === 'text' ? { ...current, body } : current,
              ),
            )
          }
        />
      );

    case 'callout':
      return (
        <>
          <Field
            id={`${baseId}-callout-tone`}
            label={copy.editor.inspector.calloutTone}
            required
          >
            <Select
              id={`${baseId}-callout-tone`}
              value={block.tone}
              onChange={(event) => {
                const tone = CALLOUT_TONES.find((item) => item === event.target.value);
                if (!tone) return;
                onApply(
                  ops.updateBlock(document, page.id, block.id, (current) =>
                    current.type === 'callout' ? { ...current, tone } : current,
                  ),
                );
              }}
            >
              {CALLOUT_TONES.map((tone) => (
                <option key={tone} value={tone}>
                  {calloutToneLabel(tone)}
                </option>
              ))}
            </Select>
          </Field>
          <TextControl
            id={`${baseId}-callout-title`}
            label={copy.editor.inspector.calloutTitle}
            value={block.title ?? ''}
            maxLength={80}
            required={false}
            onCommit={(title) =>
              onApply(
                ops.updateBlock(document, page.id, block.id, (current) => {
                  if (current.type !== 'callout') return current;
                  const next = { ...current };
                  if (title.length === 0) {
                    delete next.title;
                  } else {
                    next.title = title;
                  }
                  return next;
                }),
              )
            }
          />
          <TextControl
            id={`${baseId}-callout-body`}
            label={copy.editor.inspector.calloutBody}
            value={block.body}
            maxLength={400}
            required
            multiline
            onCommit={(body) =>
              onApply(
                ops.updateBlock(document, page.id, block.id, (current) =>
                  current.type === 'callout' ? { ...current, body } : current,
                ),
              )
            }
          />
        </>
      );

    case 'divider':
      return <p className={styles.infoText}>{copy.editor.inspector.dividerInfo}</p>;

    case 'form': {
      const formBlock: FormBlock = block;
      return (
        <>
          <CollectionSelect
            id={`${baseId}-form-collection`}
            document={document}
            value={formBlock.collectionKey}
            onOpenCollections={onOpenCollections}
            onChange={(collectionKey) =>
              onApply(ops.setBlockCollection(document, page.id, formBlock.id, collectionKey))
            }
          />
          <TextControl
            id={`${baseId}-submit-label`}
            label={copy.editor.inspector.submitLabel}
            value={formBlock.submitLabel}
            maxLength={40}
            required
            onCommit={(submitLabel) =>
              onApply(
                ops.updateBlock(document, page.id, formBlock.id, (current) =>
                  current.type === 'form' ? { ...current, submitLabel } : current,
                ),
              )
            }
          />
          <TextControl
            id={`${baseId}-success-title`}
            label={copy.editor.inspector.successTitle}
            value={formBlock.successTitle}
            maxLength={80}
            required
            onCommit={(successTitle) =>
              onApply(
                ops.updateBlock(document, page.id, formBlock.id, (current) =>
                  current.type === 'form' ? { ...current, successTitle } : current,
                ),
              )
            }
          />
          <TextControl
            id={`${baseId}-success-text`}
            label={copy.editor.inspector.successText}
            value={formBlock.successText}
            maxLength={300}
            required
            multiline
            onCommit={(successText) =>
              onApply(
                ops.updateBlock(document, page.id, formBlock.id, (current) =>
                  current.type === 'form' ? { ...current, successText } : current,
                ),
              )
            }
          />
          <TextControl
            id={`${baseId}-privacy-note`}
            label={copy.editor.inspector.privacyNote}
            value={formBlock.privacyNote ?? ''}
            maxLength={240}
            required={false}
            onCommit={(privacyNote) =>
              onApply(
                ops.updateBlock(document, page.id, formBlock.id, (current) => {
                  if (current.type !== 'form') return current;
                  const next = { ...current };
                  if (privacyNote.length === 0) {
                    delete next.privacyNote;
                  } else {
                    next.privacyNote = privacyNote;
                  }
                  return next;
                }),
              )
            }
          />
        </>
      );
    }

    case 'records': {
      const recordsBlock: RecordsBlock = block;
      const collection = document.collections.find(
        (item) => item.key === recordsBlock.collectionKey,
      );
      const fieldKeys = new Set(collection?.fields.map((field) => field.key) ?? []);
      const validSelected = recordsBlock.columns.filter((key) => fieldKeys.has(key));
      const missingColumns = recordsBlock.columns.some((key) => !fieldKeys.has(key));
      const atMin = validSelected.length <= 1;
      const atMax = validSelected.length >= 6;

      return (
        <>
          <CollectionSelect
            id={`${baseId}-records-collection`}
            document={document}
            value={recordsBlock.collectionKey}
            onOpenCollections={onOpenCollections}
            onChange={(collectionKey) =>
              onApply(ops.setBlockCollection(document, page.id, recordsBlock.id, collectionKey))
            }
          />

          {collection ? (
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>
                {copy.editor.inspector.recordsColumns}
              </legend>
              <p className={styles.help}>{copy.editor.inspector.recordsColumnsHelp}</p>
              {missingColumns ? (
                <p className={styles.warningText}>{copy.editor.inspector.missingColumn}</p>
              ) : null}
              {atMin ? (
                <p id={columnsMinId} className={styles.help}>
                  {copy.editor.inspector.recordsColumnsMin}
                </p>
              ) : null}
              {atMax ? (
                <p id={columnsMaxId} className={styles.help}>
                  {copy.editor.inspector.recordsColumnsMax}
                </p>
              ) : null}
              <div className={styles.columnList}>
                {collection.fields.map((field) => {
                  const checked = recordsBlock.columns.includes(field.key);
                  const disabled = checked ? atMin : atMax;
                  return (
                    <label key={field.key} className={styles.columnOption}>
                      <Checkbox
                        checked={checked}
                        disabled={disabled}
                        aria-describedby={
                          disabled ? (checked ? columnsMinId : columnsMaxId) : undefined
                        }
                        onChange={(event) => {
                          const selected = new Set(recordsBlock.columns);
                          if (event.target.checked) {
                            selected.add(field.key);
                          } else {
                            selected.delete(field.key);
                          }
                          const columns = collection.fields
                            .map((item) => item.key)
                            .filter((key) => selected.has(key));
                          if (columns.length < 1 || columns.length > 6) return;
                          onApply(
                            ops.updateBlock(document, page.id, recordsBlock.id, (current) =>
                              current.type === 'records' ? { ...current, columns } : current,
                            ),
                          );
                        }}
                      />
                      <span className={styles.columnLabel}>{field.label}</span>
                      <code className={styles.columnKey}>{field.key}</code>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : null}

          <NumberControl
            id={`${baseId}-records-limit`}
            label={copy.editor.inspector.recordsLimit}
            value={recordsBlock.limit}
            min={5}
            max={50}
            onCommit={(limit) =>
              onApply(
                ops.updateBlock(document, page.id, recordsBlock.id, (current) =>
                  current.type === 'records' ? { ...current, limit } : current,
                ),
              )
            }
          />

          <TextControl
            id={`${baseId}-records-empty`}
            label={copy.editor.inspector.recordsEmptyText}
            value={recordsBlock.emptyText}
            maxLength={160}
            required
            onCommit={(emptyText) =>
              onApply(
                ops.updateBlock(document, page.id, recordsBlock.id, (current) =>
                  current.type === 'records' ? { ...current, emptyText } : current,
                ),
              )
            }
          />
        </>
      );
    }

    case 'link': {
      const linkBlock: LinkBlock = block;
      return (
        <>
          <TextControl
            id={`${baseId}-link-label`}
            label={copy.editor.inspector.linkLabel}
            value={linkBlock.label}
            maxLength={40}
            required
            onCommit={(label) =>
              onApply(
                ops.updateBlock(document, page.id, linkBlock.id, (current) =>
                  current.type === 'link' ? { ...current, label } : current,
                ),
              )
            }
          />

          <Field id={`${baseId}-link-target`} label={copy.editor.inspector.linkTarget} required>
            <Select
              id={`${baseId}-link-target`}
              value={linkBlock.target.type}
              onChange={(event) => {
                if (event.target.value === 'page') {
                  const other =
                    document.pages.find((candidate) => candidate.id !== page.id) ??
                    document.pages[0];
                  if (!other) return;
                  onApply(
                    ops.updateBlock(document, page.id, linkBlock.id, (current) =>
                      current.type === 'link'
                        ? { ...current, target: { type: 'page', pageId: other.id } }
                        : current,
                    ),
                  );
                } else {
                  onApply(
                    ops.updateBlock(document, page.id, linkBlock.id, (current) =>
                      current.type === 'link'
                        ? { ...current, target: { type: 'url', url: 'https://example.com' } }
                        : current,
                    ),
                  );
                }
              }}
            >
              <option value="page">{copy.editor.inspector.linkTargetPage}</option>
              <option value="url">{copy.editor.inspector.linkTargetUrl}</option>
            </Select>
          </Field>

          {linkBlock.target.type === 'page' ? (
            <LinkPageField
              id={`${baseId}-link-page`}
              document={document}
              currentPage={page}
              pageId={linkBlock.target.pageId}
              onChange={(pageId) =>
                onApply(
                  ops.updateBlock(document, page.id, linkBlock.id, (current) =>
                    current.type === 'link'
                      ? { ...current, target: { type: 'page', pageId } }
                      : current,
                  ),
                )
              }
            />
          ) : (
            <TextControl
              id={`${baseId}-link-url`}
              label={copy.editor.inspector.linkUrl}
              value={linkBlock.target.url}
              maxLength={2048}
              required
              help={copy.editor.inspector.linkUrlHelp}
              validate={(value) =>
                isAllowedLinkUrl(value) ? undefined : copy.editor.inspector.linkUrlInvalid
              }
              onCommit={(url) =>
                onApply(
                  ops.updateBlock(document, page.id, linkBlock.id, (current) =>
                    current.type === 'link'
                      ? { ...current, target: { type: 'url', url } }
                      : current,
                  ),
                )
              }
            />
          )}
        </>
      );
    }
  }
}

function HeadingLevelField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: 2 | 3;
  onChange: (value: 2 | 3) => void;
}) {
  return (
    <Field id={id} label={copy.editor.inspector.headingLevel} required>
      <Select
        id={id}
        value={String(value)}
        onChange={(event) => onChange(event.target.value === '3' ? 3 : 2)}
      >
        <option value="2">{copy.editor.inspector.level2}</option>
        <option value="3">{copy.editor.inspector.level3}</option>
      </Select>
    </Field>
  );
}

function calloutToneLabel(tone: CalloutTone): string {
  if (tone === 'warning') return copy.editor.inspector.toneWarning;
  if (tone === 'success') return copy.editor.inspector.toneSuccess;
  return copy.editor.inspector.toneNote;
}

function CollectionSelect({
  id,
  document,
  value,
  onChange,
  onOpenCollections,
}: {
  id: string;
  document: AppDocumentV1;
  value: string;
  onChange: (collectionKey: string) => void;
  onOpenCollections: () => void;
}) {
  const exists = document.collections.some((collection) => collection.key === value);
  return (
    <>
      <Field
        id={id}
        label={copy.editor.inspector.collection}
        error={exists ? undefined : copy.editor.inspector.missingCollection}
        required
      >
        <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          {!exists ? (
            <option value={value}>
              {interpolate(copy.editor.inspector.missingCollectionOption, { key: value })}
            </option>
          ) : null}
          {document.collections.map((collection) => (
            <option key={collection.key} value={collection.key}>
              {collection.name}
            </option>
          ))}
        </Select>
      </Field>
      {!exists ? (
        <Button variant="secondary" onClick={onOpenCollections}>
          {copy.editor.panels.collections}
        </Button>
      ) : null}
    </>
  );
}

function LinkPageField({
  id,
  document,
  currentPage,
  pageId,
  onChange,
}: {
  id: string;
  document: AppDocumentV1;
  currentPage: Page;
  pageId: string;
  onChange: (pageId: string) => void;
}) {
  const target = document.pages.find((page) => page.id === pageId);
  const missing = !target;
  const self = pageId === currentPage.id;
  const error = missing
    ? copy.editor.inspector.linkMissingPage
    : self
      ? copy.editor.inspector.linkSelf
      : undefined;
  const otherPages = document.pages.filter((page) => page.id !== currentPage.id);

  return (
    <Field id={id} label={copy.editor.inspector.linkPage} error={error} required>
      <Select
        id={id}
        value={pageId}
        onChange={(event) => {
          if (event.target.value === currentPage.id) return;
          onChange(event.target.value);
        }}
      >
        {!target || self ? (
          <option value={pageId}>
            {missing ? copy.editor.inspector.linkMissingPage : copy.editor.inspector.linkSelf}
          </option>
        ) : null}
        {otherPages.map((page) => (
          <option key={page.id} value={page.id}>
            {page.title}
          </option>
        ))}
      </Select>
    </Field>
  );
}
