'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  EyeOff,
  File,
  GripVertical,
  Lock,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog.client';
import { copy, interpolate } from '@/lib/copy';
import type { AppDocumentV2, PageV2 } from '@/modules/apps/document';
import type { CanvasNode } from '@/modules/apps/node-schema';
import {
  countIncomingPageLinks,
  duplicateComponentsCommand,
  moveComponentsCommand,
  removeComponentsCommand,
  reorderComponentCommand,
  toggleNodeFlagsCommand,
  wrapComponentsCommand,
} from '@/modules/canvas/commands';
import { findNodeLocation, updateNodeMetadata } from '@/modules/canvas/tree';
const findLoc = findNodeLocation;
import { COMPONENT_META } from '@/modules/canvas/registry';
import { PaletteIcon } from './palette-icons';
import { layerTitleFor, nodeHasIssue } from './node-summary';
import type { CanvasDragData } from './types';
import styles from './panels.module.css';

export interface LayersPanelProps {
  document: AppDocumentV2;
  editPageId: string;
  selectedNodeIds: string[];
  onApplyDocument: (
    nextDoc: AppDocumentV2,
    options?: { label?: string; selectedNodeIds?: string[]; editPageId?: string },
  ) => void;
  onSelectNodes: (ids: string[], pageId?: string) => void;
  onRevealNode: (id: string) => void;
  onSelectPage: (pageId: string) => void;
  onAddPage: () => void;
  onDuplicatePage: (pageId: string) => void;
  onReorderPage: (pageId: string, direction: 'up' | 'down') => void;
  onDeletePage: (pageId: string) => void;
  onAnnounce: (message: string) => void;
}

export function LayersPanel({
  document,
  editPageId,
  selectedNodeIds,
  onApplyDocument,
  onSelectNodes,
  onRevealNode,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onReorderPage,
  onDeletePage,
  onAnnounce,
}: LayersPanelProps) {
  const page = document.pages.find((p) => p.id === editPageId) ?? document.pages[0];
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [pageToDelete, setPageToDelete] = useState<PageV2 | null>(null);
  const menuRootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-layer-menu="true"]')) return;
      setOpenMenuId(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpenMenuId(null);
      }
    };
    window.document.addEventListener('pointerdown', onPointerDown);
    window.document.addEventListener('keydown', onKey);
    return () => {
      window.document.removeEventListener('pointerdown', onPointerDown);
      window.document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  const visibleNodes = useMemo(() => {
    if (!page) return [];
    return filterLayerTree(page.nodes, query.trim().toLowerCase());
  }, [page, query]);

  if (!page) return null;

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleLayerSelect = (node: CanvasNode, event: ReactMouseEvent) => {
    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      const exists = selectedNodeIds.includes(node.id);
      const nextIds = exists
        ? selectedNodeIds.filter((id) => id !== node.id)
        : [...selectedNodeIds, node.id];
      onSelectNodes(nextIds, page.id);
    } else {
      onSelectNodes([node.id], page.id);
    }
    onRevealNode(node.id);
  };

  const applyTreeCommand = (
    result: ReturnType<typeof moveComponentsCommand>,
    label: string,
  ) => {
    if (!result.ok) {
      onAnnounce(result.reason);
      return;
    }
    onApplyDocument(result.document, { label, selectedNodeIds: result.affectedIds });
    setOpenMenuId(null);
  };

  const incomingLinks = pageToDelete ? countIncomingPageLinks(document, pageToDelete.id) : 0;

  return (
    <div className={styles.panelRoot} data-testid="layers-panel" ref={menuRootRef}>
      <div className={styles.searchRow}>
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          className={styles.searchInput}
          placeholder={copy.canvas.layers.searchPlaceholder}
          aria-label={copy.canvas.layers.searchLabel}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query ? (
          <button
            type="button"
            className={styles.iconBtnSm}
            aria-label={copy.canvas.layers.clearSearch}
            onClick={() => setQuery('')}
          >
            <X size={14} />
          </button>
        ) : null}
      </div>

      <div className={styles.panelScroll}>
        <section className={styles.stackSm} aria-label={copy.canvas.layers.pagesLabel}>
          <div className={styles.rowBetween}>
            <span className={styles.label}>{copy.canvas.layers.pagesLabel}</span>
            <button
              type="button"
              className={styles.iconBtnSm}
              title={copy.canvas.layers.addPage}
              aria-label={copy.canvas.layers.addPage}
              disabled={document.pages.length >= 30}
              onClick={onAddPage}
            >
              <Plus size={16} />
            </button>
          </div>
          <div className={styles.stackSm}>
            {document.pages.map((item, index) => {
              const active = item.id === page.id;
              return (
                <div key={item.id} className={`${styles.pageRow} ${active ? styles.pageRowActive : ''}`}>
                  <button
                    type="button"
                    className={styles.layerSelectBtn}
                    aria-pressed={active}
                    onClick={() => onSelectPage(item.id)}
                  >
                    <File size={14} aria-hidden="true" />
                    <span className={styles.layerTitleText}>
                      {item.title.trim() || copy.canvas.layers.pagesLabel}
                    </span>
                    {item.path === '' ? (
                      <span className={`${styles.badge} ${styles.badgeNeutral}`}>
                        {copy.canvas.layers.homeBadge}
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtnSm}
                    aria-label={interpolate(copy.canvas.layers.movePageUp, { title: item.title })}
                    title={interpolate(copy.canvas.layers.movePageUp, { title: item.title })}
                    disabled={index === 0}
                    onClick={() => onReorderPage(item.id, 'up')}
                  >
                    <ChevronUp size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtnSm}
                    aria-label={interpolate(copy.canvas.layers.movePageDown, { title: item.title })}
                    title={interpolate(copy.canvas.layers.movePageDown, { title: item.title })}
                    disabled={index === document.pages.length - 1}
                    onClick={() => onReorderPage(item.id, 'down')}
                  >
                    <ChevronDown size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtnSm}
                    aria-label={`${copy.canvas.layers.duplicatePage}: ${item.title}`}
                    title={copy.canvas.layers.duplicatePage}
                    disabled={document.pages.length >= 30}
                    onClick={() => onDuplicatePage(item.id)}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtnSm}
                    aria-label={`${copy.canvas.layers.deletePage}: ${item.title}`}
                    title={
                      document.pages.length <= 1
                        ? copy.canvas.layers.lastPageNotice
                        : copy.canvas.layers.deletePage
                    }
                    disabled={document.pages.length <= 1}
                    onClick={() => setPageToDelete(item)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
          {document.pages.length <= 1 ? (
            <p className={styles.hint}>{copy.canvas.layers.lastPageNotice}</p>
          ) : null}
        </section>

        <hr className={styles.divider} />

        <section className={styles.stackSm} aria-label={copy.canvas.layers.title}>
          {page.nodes.length === 0 ? (
            <div className={styles.infoBox}>
              <strong>{copy.canvas.layers.emptyLayers}</strong>
              <span>{copy.canvas.stage.emptyDropBody}</span>
            </div>
          ) : visibleNodes.length === 0 ? (
            <p className={styles.hint}>{copy.canvas.palette.emptyTitle}</p>
          ) : (
            <ul className={styles.layerTreeList}>
              {visibleNodes.map((node) => (
                <LayerTreeItem
                  key={node.id}
                  node={node}
                  page={page}
                  document={document}
                  depth={0}
                  collapsedIds={query.trim() ? new Set<string>() : collapsed}
                  selectedNodeIds={selectedNodeIds}
                  openMenuId={openMenuId}
                  renamingId={renamingId}
                  onToggleCollapsed={toggleCollapsed}
                  onSelect={handleLayerSelect}
                  onOpenMenu={(id) => setOpenMenuId((prev) => (prev === id ? null : id))}
                  onCloseMenu={() => setOpenMenuId(null)}
                  onStartRename={(id) => {
                    setRenamingId(id);
                    setOpenMenuId(null);
                  }}
                  onFinishRename={(id, name) => {
                    const nodes = updateNodeMetadata(page.nodes, id, { name: name || undefined });
                    onApplyDocument(
                      { ...document, pages: document.pages.map((p) => (p.id === page.id ? { ...p, nodes } : p)) },
                      { label: copy.canvas.layers.rename },
                    );
                    setRenamingId(null);
                  }}
                  onCancelRename={() => setRenamingId(null)}
                  onCommand={(cmd, nodeId) => {
                    if (cmd === 'duplicate') {
                      const dupRes = duplicateComponentsCommand(document, page.id, [nodeId]);
                      onApplyDocument(dupRes.document, {
                        label: copy.canvas.layers.duplicate,
                        selectedNodeIds: dupRes.newIds,
                      });
                    } else if (cmd === 'up' || cmd === 'down' || cmd === 'front' || cmd === 'back') {
                      const nextDoc = reorderComponentCommand(document, page.id, nodeId, cmd);
                      onApplyDocument(nextDoc, { label: copy.canvas.layers.moveUp });
                    } else if (cmd === 'lock' || cmd === 'hide') {
                      const nextDoc = toggleNodeFlagsCommand(document, page.id, [nodeId], cmd === 'lock' ? 'locked' : 'hidden');
                      onApplyDocument(nextDoc, { label: copy.canvas.layers.lock });
                    } else if (cmd === 'wrap') {
                      applyTreeCommand(wrapComponentsCommand(document, page.id, [nodeId], 'stack'), copy.canvas.layers.wrapInStack);
                    } else if (cmd === 'root') {
                      const loc = findLoc(page.nodes, nodeId);
                      if (loc) {
                        applyTreeCommand(
                          moveComponentsCommand(document, page.id, [nodeId], null, page.nodes.length),
                          copy.canvas.layers.moveToPageRoot,
                        );
                      }
                    } else if (cmd === 'out') {
                      const loc = findLoc(page.nodes, nodeId);
                      if (loc && loc.parent) {
                        const parentLoc = findLoc(page.nodes, loc.parent.id);
                        if (parentLoc) {
                          applyTreeCommand(
                            moveComponentsCommand(
                              document,
                              page.id,
                              [nodeId],
                              parentLoc.parent?.id ?? null,
                              parentLoc.index + 1,
                            ),
                            copy.canvas.layers.moveOutOfParent,
                          );
                        }
                      }
                    } else if (cmd === 'selectParent') {
                      const loc = findLoc(page.nodes, nodeId);
                      if (loc?.parent) {
                        onSelectNodes([loc.parent.id], page.id);
                        onRevealNode(loc.parent.id);
                      }
                    } else if (cmd === 'delete') {
                      const res = removeComponentsCommand(document, page.id, [nodeId]);
                      onApplyDocument(res.document, { label: copy.canvas.layers.delete, selectedNodeIds: [] });
                      onAnnounce(copy.canvas.messages.deleted);
                    }
                    setOpenMenuId(null);
                  }}
                />
              ))}
            </ul>
          )}
        </section>
      </div>

      <Dialog
        open={pageToDelete !== null}
        onClose={() => setPageToDelete(null)}
        title={copy.canvas.layers.deletePage}
        description={
          pageToDelete
            ? interpolate(copy.canvas.layers.deletePageConfirm, { title: pageToDelete.title })
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setPageToDelete(null)}>
              {copy.common.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (pageToDelete) onDeletePage(pageToDelete.id);
                setPageToDelete(null);
              }}
            >
              {copy.editor.collections.confirmDelete}
            </Button>
          </>
        }
      >
        {pageToDelete ? (
          <div className={styles.stackSm}>
            {incomingLinks > 0 ? (
              <p className={styles.warningBox}>
                {interpolate(copy.canvas.layers.linkRefsWarning, { count: incomingLinks })}
              </p>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

function locParentExists(nodes: readonly CanvasNode[], id: string): boolean {
  return Boolean(findNodeLocation(nodes, id)?.parent);
}

function filterLayerTree(nodes: readonly CanvasNode[], query: string): CanvasNode[] {
  if (!query) return [...nodes];
  const result: CanvasNode[] = [];
  for (const node of nodes) {
    const children = filterLayerTree(node.children, query);
    const selfMatch =
      layerTitleFor(node).toLowerCase().includes(query) ||
      COMPONENT_META[node.type].label.toLowerCase().includes(query);
    if (selfMatch || children.length > 0) {
      result.push({ ...node, children } as CanvasNode);
    }
  }
  return result;
}

interface LayerItemProps {
  node: CanvasNode;
  page: PageV2;
  document: AppDocumentV2;
  depth: number;
  collapsedIds: ReadonlySet<string>;
  selectedNodeIds: string[];
  openMenuId: string | null;
  renamingId: string | null;
  onToggleCollapsed: (id: string) => void;
  onSelect: (node: CanvasNode, event: ReactMouseEvent) => void;
  onOpenMenu: (id: string) => void;
  onCloseMenu: () => void;
  onStartRename: (id: string) => void;
  onFinishRename: (id: string, name: string) => void;
  onCancelRename: () => void;
  onCommand: (
    cmd:
      | 'duplicate'
      | 'up'
      | 'down'
      | 'front'
      | 'back'
      | 'lock'
      | 'hide'
      | 'wrap'
      | 'root'
      | 'out'
      | 'selectParent'
      | 'delete',
    nodeId: string,
  ) => void;
}

function LayerTreeItem(props: LayerItemProps) {
  const {
    node,
    page,
    document,
    depth,
    collapsedIds,
    selectedNodeIds,
    openMenuId,
    renamingId,
  } = props;
  const meta = COMPONENT_META[node.type];
  const hasChildren = node.children.length > 0 && meta.isContainer;
  const expanded = !collapsedIds.has(node.id);
  const selected = selectedNodeIds.includes(node.id);
  const title = layerTitleFor(node);
  const issue = nodeHasIssue(node, page, document);
  const menuOpen = openMenuId === node.id;
  const renameOpen = renamingId === node.id;
  const menuRef = useRef<HTMLDivElement>(null);

  const dragData: CanvasDragData = { source: 'layers', nodeId: node.id, label: title };
  const { attributes, listeners, setNodeRef: setDragRef, isDragging } = useDraggable({
    id: `layer:${node.id}`,
    data: dragData,
    disabled: Boolean(node.locked),
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `layer-drop:${node.id}`,
    data: { targetNodeId: node.id },
  });

  useEffect(() => {
    if (!menuOpen) return;
    const timer = window.setTimeout(() => {
      menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [menuOpen]);

  return (
    <li ref={setDropRef}>
      <div
        className={`${styles.layerRow} ${selected ? styles.layerRowSelected : ''}`}
        style={{
          paddingLeft: depth * 12 + 2,
          ...(isOver ? { outline: '2px solid var(--canvas-drop)', outlineOffset: '-2px' } : {}),
          ...(isDragging ? { opacity: 0.45 } : {}),
        }}
        data-layer-row={node.id}
      >
        {hasChildren ? (
          <button
            type="button"
            className={styles.iconBtnSm}
            style={{ width: 24, minWidth: 24, height: 28 }}
            aria-label={
              expanded
                ? interpolate(copy.canvas.layers.collapse, { name: title })
                : interpolate(copy.canvas.layers.expand, { name: title })
            }
            aria-expanded={expanded}
            onClick={() => props.onToggleCollapsed(node.id)}
          >
            {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
        ) : (
          <span style={{ width: 8, flexShrink: 0 }} aria-hidden="true" />
        )}
        <button
          type="button"
          ref={setDragRef}
          className={styles.layerSelectBtn}
          aria-pressed={selected}
          aria-current={selected ? 'true' : undefined}
          title={`${meta.label} — ${meta.description}`}
          onClick={(event) => props.onSelect(node, event)}
        >
          <PaletteIcon name={meta.icon} size={14} />
          <span className={styles.layerTitleText}>{title}</span>
          {issue ? (
            <span title={copy.canvas.layers.issueBadge} aria-label={copy.canvas.layers.issueBadge}>
              <AlertTriangle size={12} color="var(--color-warning)" />
            </span>
          ) : null}
          {node.hidden ? (
            <EyeOff size={12} aria-label={copy.canvas.layers.hiddenBadge} />
          ) : null}
          {node.locked ? (
            <Lock size={12} aria-label={copy.canvas.layers.lockedBadge} />
          ) : null}
        </button>
        <button
          type="button"
          className={styles.iconBtnSm}
          style={{ width: 24, minWidth: 24, height: 28, cursor: node.locked ? 'not-allowed' : 'grab' }}
          aria-label={interpolate(copy.canvas.palette.dragLabel, { name: title })}
          disabled={Boolean(node.locked)}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={12} />
        </button>
        <div className={styles.menuWrap} data-layer-menu="true">
          <button
            type="button"
            className={styles.iconBtnSm}
            style={{ width: 28, minWidth: 28, height: 30 }}
            aria-label={interpolate(copy.canvas.layers.layerMenu, { name: title })}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => props.onOpenMenu(node.id)}
          >
            <MoreHorizontal size={14} />
          </button>
          {menuOpen ? (
            <div ref={menuRef} className={styles.menu} role="menu" data-layer-menu="true">
              <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onStartRename(node.id)}>
                {copy.canvas.layers.rename}
              </button>
              <button type="button" role="menuitem" className={styles.menuItem} disabled={Boolean(node.locked)} onClick={() => props.onCommand('duplicate', node.id)}>
                {copy.canvas.layers.duplicate}
              </button>
              <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onCommand('up', node.id)}>
                {copy.canvas.layers.moveUp}
              </button>
              <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onCommand('down', node.id)}>
                {copy.canvas.layers.moveDown}
              </button>
              {locParentExists(page.nodes, node.id) ? (
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onCommand('selectParent', node.id)}>
                  {copy.canvas.layers.moveToParent}
                </button>
              ) : null}
              {depth > 0 ? (
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onCommand('out', node.id)}>
                  {copy.canvas.layers.moveOutOfParent}
                </button>
              ) : null}
              <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onCommand('root', node.id)}>
                {copy.canvas.layers.moveToPageRoot}
              </button>
              <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onCommand('wrap', node.id)}>
                {copy.canvas.layers.wrapInStack}
              </button>
              <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onCommand('lock', node.id)}>
                {node.locked ? copy.canvas.layers.unlock : copy.canvas.layers.lock}
              </button>
              <button type="button" role="menuitem" className={styles.menuItem} onClick={() => props.onCommand('hide', node.id)}>
                {node.hidden ? copy.canvas.layers.show : copy.canvas.layers.hide}
              </button>
              <button type="button" role="menuitem" className={`${styles.menuItem} ${styles.menuItemDanger}`} disabled={Boolean(node.locked)} onClick={() => props.onCommand('delete', node.id)}>
                {copy.canvas.layers.delete}
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {renameOpen ? (
        <div className={styles.card} style={{ marginBottom: 6, marginLeft: depth * 12 }}>
          <RenameActions
            initialName={node.name ?? ''}
            onSave={(value) => props.onFinishRename(node.id, value)}
            onCancel={props.onCancelRename}
          />
        </div>
      ) : null}
      {hasChildren && expanded ? (
        <ul className={styles.layerTreeList}>
          {node.children.map((child) => (
            <LayerTreeItem
              key={child.id}
              {...props}
              node={child}
              depth={depth + 1}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function RenameActions({
  initialName,
  onSave,
  onCancel,
}: {
  initialName: string;
  onSave: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initialName);
  return (
    <div className={styles.stackSm}>
      <input
        type="text"
        className={styles.input}
        value={value}
        maxLength={60}
        aria-label={copy.canvas.inspector.layerNameLabel}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onSave(value.trim());
          if (event.key === 'Escape') {
            event.stopPropagation();
            onCancel();
          }
        }}
      />
      <div className={styles.row}>
        <Button onClick={() => onSave(value.trim())}>{copy.canvas.layers.renameApply}</Button>
        <Button variant="secondary" onClick={onCancel}>
          {copy.common.cancel}
        </Button>
      </div>
    </div>
  );
}
