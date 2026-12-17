'use client';

import { useId, useState } from 'react';
import { Button, IconButton } from '@/components/ui/Button';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  DatabaseIcon,
  PlusIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { cx } from '@/components/ui/cx';
import { copy, interpolate } from '@/lib/copy';
import { BLOCK_TYPES, MAX_BLOCKS_PER_PAGE, MAX_PAGES } from '@/modules/apps/document';
import type { AppDocumentV1, BlockType } from '@/modules/apps/document';
import type { EditorSelection } from '@/modules/apps/editor-state';
import * as ops from '@/modules/apps/editor-ops';
import { blockSummary, blockTypeLabel } from './EditorControls.client';
import styles from './EditorStructure.module.css';

export interface EditorStructureProps {
  document: AppDocumentV1;
  selection: EditorSelection;
  onSelectPage: (pageId: string) => void;
  onSelectBlock: (pageId: string, blockId: string) => void;
  onApply: (document: AppDocumentV1, selection?: Partial<EditorSelection>) => void;
  onOpenCollections: () => void;
  onAddBlock: (pageId: string, type: BlockType, afterBlockId: string | null) => void;
}

export function EditorStructure({
  document,
  selection,
  onSelectPage,
  onSelectBlock,
  onApply,
  onOpenCollections,
  onAddBlock,
}: EditorStructureProps) {
  const pagesMinNoticeId = useId();
  const pagesMaxNoticeId = useId();
  const blocksMaxNoticeId = useId();
  const blockMenuId = useId();
  const [confirmPageId, setConfirmPageId] = useState<string | null>(null);
  const [blockMenuOpen, setBlockMenuOpen] = useState(false);

  const selectedPage =
    document.pages.find((page) => page.id === selection.pageId) ?? document.pages[0];
  if (!selectedPage) return null;

  const pagesAtMax = document.pages.length >= MAX_PAGES;
  const pagesAtMin = document.pages.length <= 1;
  const blocksAtMax = selectedPage.blocks.length >= MAX_BLOCKS_PER_PAGE;

  const handleAddPage = () => {
    const next = ops.addPage(document);
    if (!next) return;
    const created = next.pages[next.pages.length - 1];
    onApply(next, created ? { pageId: created.id, blockId: null } : undefined);
    setBlockMenuOpen(false);
  };

  const handlePageDelete = (pageId: string) => {
    const next = ops.deletePage(document, pageId);
    setConfirmPageId(null);
    if (next !== document) onApply(next);
  };

  const handleMovePage = (pageId: string, direction: ops.Direction) => {
    const next = ops.movePage(document, pageId, direction);
    if (next !== document) onApply(next);
  };

  const handleMoveBlock = (blockId: string, direction: ops.Direction) => {
    const next = ops.moveBlock(document, selectedPage.id, blockId, direction);
    if (next !== document) onApply(next);
  };

  return (
    <div className={styles.structure}>
      <section className={styles.section} aria-labelledby={`${pagesMaxNoticeId}-pages-heading`}>
        <div className={styles.sectionHeader}>
          <h2 id={`${pagesMaxNoticeId}-pages-heading`} className={styles.heading}>
            {copy.editor.panels.pagesHeading}
          </h2>
          <Button
            variant="secondary"
            className={styles.addButton}
            disabled={pagesAtMax}
            aria-describedby={pagesAtMax ? pagesMaxNoticeId : undefined}
            onClick={handleAddPage}
          >
            <PlusIcon />
            <span>{copy.editor.pages.add}</span>
          </Button>
        </div>
        {pagesAtMax ? (
          <p id={pagesMaxNoticeId} className={styles.boundNotice}>
            {copy.editor.pages.limitReached}
          </p>
        ) : null}
        {pagesAtMin ? (
          <p id={pagesMinNoticeId} className={styles.boundNotice}>
            {copy.editor.pages.minNotice}
          </p>
        ) : null}
        <ol className={styles.list}>
          {document.pages.map((page, index) => {
            const selected = page.id === selection.pageId;
            const confirming = confirmPageId === page.id;
            return (
              <li key={page.id} className={styles.pageItem}>
                <div className={cx(styles.row, selected && styles.rowSelected)}>
                  <button
                    type="button"
                    className={styles.rowSelect}
                    aria-pressed={selected}
                    onClick={() => onSelectPage(page.id)}
                  >
                    <span className={styles.rowIndex}>{index + 1}</span>
                    <span className={styles.rowLabel}>{page.title}</span>
                  </button>
                  <div className={styles.rowActions}>
                    <IconButton
                      label={interpolate(copy.editor.pages.moveUp, { title: page.title })}
                      disabled={index === 0}
                      onClick={() => handleMovePage(page.id, 'up')}
                    >
                      <ArrowUpIcon />
                    </IconButton>
                    <IconButton
                      label={interpolate(copy.editor.pages.moveDown, { title: page.title })}
                      disabled={index === document.pages.length - 1}
                      onClick={() => handleMovePage(page.id, 'down')}
                    >
                      <ArrowDownIcon />
                    </IconButton>
                    <IconButton
                      label={interpolate(copy.editor.pages.deleteLabel, { title: page.title })}
                      disabled={pagesAtMin}
                      aria-describedby={pagesAtMin ? pagesMinNoticeId : undefined}
                      onClick={() => setConfirmPageId(confirming ? null : page.id)}
                    >
                      <TrashIcon />
                    </IconButton>
                  </div>
                </div>
                {confirming ? (
                  <div className={styles.confirmRow}>
                    <p className={styles.confirmText}>
                      {interpolate(copy.editor.pages.deleteConfirm, { title: page.title })}
                    </p>
                    <div className={styles.confirmActions}>
                      <Button variant="destructive" onClick={() => handlePageDelete(page.id)}>
                        {copy.editor.pages.confirmDelete}
                      </Button>
                      <Button variant="secondary" onClick={() => setConfirmPageId(null)}>
                        {copy.editor.pages.cancel}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </section>

      <section className={styles.section} aria-labelledby={`${blocksMaxNoticeId}-blocks-heading`}>
        <div className={styles.sectionHeader}>
          <h2 id={`${blocksMaxNoticeId}-blocks-heading`} className={styles.heading}>
            {copy.editor.panels.blocksHeading}
          </h2>
          <Button
            variant="secondary"
            className={styles.addButton}
            disabled={blocksAtMax}
            aria-expanded={blockMenuOpen}
            aria-controls={blockMenuId}
            aria-describedby={blocksAtMax ? blocksMaxNoticeId : undefined}
            onClick={() => setBlockMenuOpen((open) => !open)}
          >
            <PlusIcon />
            <span>{copy.editor.blocks.add}</span>
          </Button>
        </div>
        <p className={styles.contextLine}>{selectedPage.title}</p>
        {blocksAtMax ? (
          <p id={blocksMaxNoticeId} className={styles.boundNotice}>
            {copy.editor.blocks.limitReached}
          </p>
        ) : null}
        {blockMenuOpen && !blocksAtMax ? (
          <div id={blockMenuId} className={styles.blockMenu} role="group" aria-label={copy.editor.blocks.add}>
            {BLOCK_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={styles.blockTypeButton}
                onClick={() => {
                  const afterBlockId = selection.pageId === selectedPage.id ? selection.blockId : null;
                  onAddBlock(selectedPage.id, type, afterBlockId);
                  setBlockMenuOpen(false);
                }}
              >
                {blockTypeLabel(type)}
              </button>
            ))}
          </div>
        ) : null}
        {selectedPage.blocks.length === 0 ? (
          <p className={styles.emptyText}>{copy.editor.blocks.empty}</p>
        ) : (
          <ol className={styles.list}>
            {selectedPage.blocks.map((block, index) => {
              const selected =
                selection.pageId === selectedPage.id && selection.blockId === block.id;
              const summary = blockSummary(block, document);
              return (
                <li key={block.id}>
                  <div className={cx(styles.row, selected && styles.rowSelected)}>
                    <button
                      type="button"
                      className={styles.rowSelect}
                      aria-label={interpolate(copy.editor.blocks.selectLabel, {
                        index: index + 1,
                        label: summary,
                      })}
                      aria-pressed={selected}
                      onClick={() => onSelectBlock(selectedPage.id, block.id)}
                    >
                      <span className={styles.rowIndex}>{index + 1}</span>
                      <span className={styles.rowLabel}>{summary}</span>
                    </button>
                    <div className={styles.rowActions}>
                      <IconButton
                        label={interpolate(copy.editor.blocks.moveUp, { index: index + 1 })}
                        disabled={index === 0}
                        onClick={() => handleMoveBlock(block.id, 'up')}
                      >
                        <ArrowUpIcon />
                      </IconButton>
                      <IconButton
                        label={interpolate(copy.editor.blocks.moveDown, { index: index + 1 })}
                        disabled={index === selectedPage.blocks.length - 1}
                        onClick={() => handleMoveBlock(block.id, 'down')}
                      >
                        <ArrowDownIcon />
                      </IconButton>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className={styles.collectionsAction}>
        <Button variant="secondary" fullWidth onClick={onOpenCollections}>
          <DatabaseIcon />
          <span>{copy.editor.panels.collections}</span>
        </Button>
      </div>
    </div>
  );
}
