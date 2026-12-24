'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { useDraggable } from '@dnd-kit/core';
import {
  ArrowDown,
  ArrowUp,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Lock,
  MoveHorizontal,
  MoveVertical,
  Package,
  Columns3,
  CopyPlus,
  Rows3,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import { copy, interpolate } from '@/lib/copy';
import type { AppDocumentV2 } from '@/modules/apps/document';
import type { Breakpoint, CanvasNode, NodeFrame } from '@/modules/apps/node-schema';
import { isContainerComponentType } from '@/modules/apps/node-schema';
import {
  alignComponentsCommand,
  nudgeComponentsCommand,
  removeComponentsCommand,
  reorderComponentCommand,
  toggleNodeFlagsCommand,
  updateNodeFrameCommand,
  wrapComponentsCommand,
} from '@/modules/canvas/commands';
import { findNodeById, findNodeLocation } from '@/modules/canvas/tree';
import { resolveAppearanceAtBreakpoint } from '@/modules/canvas/style';
import type { EditorDevice, EditorMode } from '@/modules/apps/editor-state';
import { COMPONENT_META } from '@/modules/canvas/registry';
import { PaletteIcon } from './palette-icons';
import { getNodeRectsRelativeToArtboard } from './stage-geometry';
import { breakpointForDevice, DEVICE_WIDTHS, type CanvasDragData, type DropIndicator, type RectGeometry } from './types';
import styles from './stage.module.css';
import editorStyles from '../../../app/(studio)/studio/[appId]/editor.module.css';

export interface CanvasStageProps {
  document: AppDocumentV2;
  editPageId: string;
  previewPageId: string;
  mode: EditorMode;
  device: EditorDevice;
  zoom: number;
  snapEnabled: boolean;
  snapSize: number;
  gridEnabled: boolean;
  rulersEnabled: boolean;
  selectedNodeIds: string[];
  primarySelectedId: string | null;
  editingNodeId: string | null;
  dropIndicator: DropIndicator | null;
  recordsByNode: Record<string, readonly { id: string; data: Record<string, unknown> }[]>;
  countsByCollection: Record<string, number>;
  onViewportWidthChange: (width: number) => void;
  onRegisterArtboard: (el: HTMLElement | null) => void;
  onSelect: (ids: string[], primaryId?: string | null) => void;
  onApplyDocument: (
    nextDoc: AppDocumentV2,
    options?: { label?: string; coalesceKey?: string; skipHistory?: boolean },
  ) => void;
  onBeginTransaction: (label?: string) => void;
  onEndTransaction: () => void;
  onInlineStart: (nodeId: string) => void;
  onInlineChange: (nodeId: string, value: string) => void;
  onInlineCommit: () => void;
  onInlineCancel: () => void;
  onPositionModeChange: (ids: string[], positioned: boolean) => void;
  onDuplicate: (ids: string[]) => void;
  onCopy: (ids: string[]) => void;
  onPaste: () => void;
  onAnnounce: (message: string) => void;
  onWheelZoom: (deltaY: number) => void;
  onPreviewNavigate: (pageId: string) => void;
  onPreviewFormSubmit: (submission: unknown) => void;
}

export function CanvasStage({
  document,
  editPageId,
  previewPageId,
  mode,
  device,
  zoom,
  snapEnabled,
  snapSize,
  gridEnabled,
  rulersEnabled,
  selectedNodeIds,
  primarySelectedId,
  editingNodeId,
  dropIndicator,
  recordsByNode,
  countsByCollection,
  onViewportWidthChange,
  onRegisterArtboard,
  onSelect,
  onApplyDocument,
  onBeginTransaction,
  onEndTransaction,
  onInlineStart,
  onInlineChange,
  onInlineCommit,
  onInlineCancel,
  onPositionModeChange,
  onDuplicate,
  onCopy,
  onPaste,
  onAnnounce,
  onWheelZoom,
  onPreviewNavigate,
  onPreviewFormSubmit,
}: CanvasStageProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const artboardInnerRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const topRulerTicksRef = useRef<HTMLDivElement>(null);
  const leftRulerTicksRef = useRef<HTMLDivElement>(null);
  const [artboardHeight, setArtboardHeight] = useState(800);
  const [rectMap, setRectMap] = useState<Record<string, RectGeometry>>({});
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; nodeId: string | null } | null>(null);
  const [marquee, setMarquee] = useState<RectGeometry | null>(null);
  const marqueeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseIds: string[];
  } | null>(null);

  const activePageId = mode === 'preview' ? previewPageId : editPageId;
  const page = document.pages.find((p) => p.id === activePageId) ?? document.pages[0];
  const pageNodes = useMemo(() => page?.nodes ?? [], [page]);
  const deviceWidth = DEVICE_WIDTHS[device];
  const breakpoint = breakpointForDevice(device);

  useEffect(() => {
    onRegisterArtboard(artboardInnerRef.current);
    return () => onRegisterArtboard(null);
  }, [onRegisterArtboard]);

  const activeHoveredNodeId = mode === 'edit' ? hoveredNodeId : null;
  const activeContextMenu = mode === 'edit' ? contextMenu : null;

  const refreshGeometry = useCallback(() => {
    const inner = artboardInnerRef.current;
    if (!inner) return;
    const h = inner.offsetHeight;
    if (h > 0) setArtboardHeight((prev) => (Math.abs(prev - h) > 1 ? h : prev));
    const ids =
      mode === 'edit'
        ? Array.from(new Set([...selectedNodeIds, ...(activeHoveredNodeId ? [activeHoveredNodeId] : [])]))
        : [];
    setRectMap(getNodeRectsRelativeToArtboard(inner, ids, zoom));
  }, [activeHoveredNodeId, mode, selectedNodeIds, zoom]);

  useLayoutEffect(() => {
    refreshGeometry();
    const raf = window.requestAnimationFrame(refreshGeometry);
    return () => window.cancelAnimationFrame(raf);
  }, [refreshGeometry, document, editPageId, previewPageId, device, mode]);

  useEffect(() => {
    const inner = artboardInnerRef.current;
    const viewport = viewportRef.current;
    if (viewport) onViewportWidthChange(Math.max(200, viewport.clientWidth - 56));
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (viewport) onViewportWidthChange(Math.max(200, viewport.clientWidth - 56));
      refreshGeometry();
    });
    if (inner) ro.observe(inner);
    if (viewport) ro.observe(viewport);
    window.addEventListener('resize', refreshGeometry);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', refreshGeometry);
    };
  }, [onViewportWidthChange, refreshGeometry, mode]);

  // Highlight selected & hovered DOM nodes without touching layout.
  useLayoutEffect(() => {
    const inner = artboardInnerRef.current;
    if (!inner) return;
    const previousSelected = inner.querySelectorAll('[data-canvas-selected]');
    previousSelected.forEach((el) => {
      el.removeAttribute('data-canvas-selected');
      el.removeAttribute('data-canvas-primary');
    });
    const previousHovered = inner.querySelectorAll('[data-canvas-hovered]');
    previousHovered.forEach((el) => el.removeAttribute('data-canvas-hovered'));

    if (mode !== 'edit') return;
    for (const id of selectedNodeIds) {
      const el = findDomNode(inner, id);
      if (el) {
        el.setAttribute('data-canvas-selected', 'true');
        if (id === primarySelectedId) el.setAttribute('data-canvas-primary', 'true');
      }
    }
    if (activeHoveredNodeId && !selectedNodeIds.includes(activeHoveredNodeId)) {
      const el = findDomNode(inner, activeHoveredNodeId);
      if (el) el.setAttribute('data-canvas-hovered', 'true');
    }
  }, [selectedNodeIds, primarySelectedId, activeHoveredNodeId, document, editPageId, mode, zoom]);

  // Close context menu on Escape / outside click.
  useEffect(() => {
    if (!activeContextMenu) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-canvas-context-menu="true"]')) return;
      setContextMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setContextMenu(null);
      }
    };
    window.document.addEventListener('pointerdown', onDown);
    window.document.addEventListener('keydown', onKey, true);
    return () => {
      window.document.removeEventListener('pointerdown', onDown);
      window.document.removeEventListener('keydown', onKey, true);
    };
  }, [activeContextMenu]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheelNative = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        onWheelZoom(event.deltaY);
      }
    };
    vp.addEventListener('wheel', onWheelNative, { passive: false });
    return () => vp.removeEventListener('wheel', onWheelNative);
  }, [onWheelZoom]);

  if (!page) return null;

  const handleClickCapture = (event: React.MouseEvent) => {
    if (mode !== 'edit') return;
    if (suppressClickRef.current) {
      // A pointer gesture that started on a handle/toolbar must not be treated
      // as a background click (which would clear the current selection).
      suppressClickRef.current = false;
      return;
    }
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('[data-canvas-ui="true"]')) return;

    const nodeEl = target.closest<HTMLElement>('[data-node-id]');
    if (nodeEl && artboardInnerRef.current?.contains(nodeEl)) {
      const id = nodeEl.getAttribute('data-node-id');
      if (id && findNodeById(pageNodes, id)) {
        if (editingNodeId && editingNodeId !== id) onInlineCommit();
        event.preventDefault();
        if (event.shiftKey || event.ctrlKey || event.metaKey) {
          const next = selectedNodeIds.includes(id)
            ? selectedNodeIds.filter((item) => item !== id)
            : [...selectedNodeIds, id];
          onSelect(next, id);
        } else {
          onSelect([id], id);
        }
        return;
      }
    }

    // Clicked page background / empty area.
    if (editingNodeId) onInlineCommit();
    if (!event.shiftKey && !event.ctrlKey && !event.metaKey) {
      onSelect([], null);
    }
  };

  const handleDoubleClick = (event: React.MouseEvent) => {
    if (mode !== 'edit') return;
    const target = event.target as HTMLElement | null;
    if (!target || target.closest('[data-canvas-ui="true"]')) return;
    const nodeEl = target.closest<HTMLElement>('[data-node-id]');
    const id = nodeEl?.getAttribute('data-node-id');
    if (!id) return;
    const node = findNodeById(pageNodes, id);
    if (!node || node.locked) return;
    if (node.type === 'heading' || node.type === 'text' || node.type === 'link' || node.type === 'button') {
      event.preventDefault();
      onSelect([node.id], node.id);
      onInlineStart(node.id);
    }
  };

  const handleMouseMove = (event: React.MouseEvent) => {
    if (mode !== 'edit' || marqueeRef.current) return;
    const target = event.target as HTMLElement | null;
    const nodeEl = target?.closest<HTMLElement>('[data-node-id]');
    const id = nodeEl?.getAttribute('data-node-id') ?? null;
    if (id !== hoveredNodeId) setHoveredNodeId(id);
  };

  const handleContextMenu = (event: React.MouseEvent) => {
    if (mode !== 'edit') {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    const target = event.target as HTMLElement | null;
    const nodeEl = target?.closest<HTMLElement>('[data-node-id]');
    const id = nodeEl?.getAttribute('data-node-id') ?? null;
    if (id && !selectedNodeIds.includes(id)) onSelect([id], id);
    setContextMenu({
      x: Math.min(event.clientX, window.innerWidth - 240),
      y: Math.min(event.clientY, window.innerHeight - 360),
      nodeId: id,
    });
  };

  const handleViewportPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (mode !== 'edit' || event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('[data-canvas-ui="true"]')) return;
    if (target.closest('[data-node-id]')) return;
    if (editingNodeId) onInlineCommit();

    marqueeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseIds: event.shiftKey || event.ctrlKey || event.metaKey ? [...selectedNodeIds] : [],
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleViewportPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const m = marqueeRef.current;
    if (!m || m.pointerId !== event.pointerId) return;
    const left = Math.min(m.startX, event.clientX);
    const top = Math.min(m.startY, event.clientY);
    const width = Math.abs(event.clientX - m.startX);
    const height = Math.abs(event.clientY - m.startY);
    setMarquee({ left, top, width, height });

    if (width < 4 && height < 4) return;
    const inner = artboardInnerRef.current;
    if (!inner) return;
    const box = { left, top, right: left + width, bottom: top + height };
    const matched: string[] = [];
    const matchedSet = new Set<string>();
    const els = inner.querySelectorAll<HTMLElement>('[data-node-id]');
    els.forEach((el) => {
      const id = el.getAttribute('data-node-id');
      if (!id || matchedSet.has(id)) return;
      const node = findNodeById(pageNodes, id);
      if (!node || node.locked) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const intersects = !(r.right < box.left || r.left > box.right || r.bottom < box.top || r.top > box.bottom);
      if (intersects) {
        matched.push(id);
        matchedSet.add(id);
      }
    });
    // Exclude descendants whose ancestor is already selected by marquee.
    const topIds = matched.filter((id) => {
      const loc = findNodeLocation(pageNodes, id);
      return !loc?.ancestors.some((a) => matchedSet.has(a.id));
    });
    onSelect(Array.from(new Set([...m.baseIds, ...topIds])), topIds[topIds.length - 1] ?? null);
  };

  const handleViewportPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const m = marqueeRef.current;
    if (!m || m.pointerId !== event.pointerId) return;
    marqueeRef.current = null;
    setMarquee(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // pointer already released
    }
    const moved = Math.abs(event.clientX - m.startX) + Math.abs(event.clientY - m.startY);
    if (moved < 4) onSelect(m.baseIds, m.baseIds[m.baseIds.length - 1] ?? null);
  };

  const handleScroll = () => {
    const vp = viewportRef.current;
    if (!vp) return;
    if (topRulerTicksRef.current) {
      topRulerTicksRef.current.style.transform = `translateX(${-vp.scrollLeft}px)`;
    }
    if (leftRulerTicksRef.current) {
      leftRulerTicksRef.current.style.transform = `translateY(${-vp.scrollTop}px)`;
    }
  };

  const primaryNode = primarySelectedId ? findNodeById(pageNodes, primarySelectedId) ?? null : null;
  const primaryRect = primaryNode ? rectMap[primaryNode.id] : undefined;
  const showHandles =
    mode === 'edit' && primaryNode !== null && primaryRect !== undefined && selectedNodeIds.length >= 1;

  return (
    <div
      className={styles.stageRoot}
      data-testid="editor-canvas"
      onContextMenu={handleContextMenu}
    >
      {mode === 'edit' && selectedNodeIds.length > 0 ? (
        <SelectionToolbar
          document={document}
          editPageId={editPageId}
          pageNodes={pageNodes}
          selectedNodeIds={selectedNodeIds}
          primaryNode={primaryNode}
          breakpoint={breakpoint}
          onSelect={onSelect}
          onApplyDocument={onApplyDocument}
          onPositionModeChange={onPositionModeChange}
          onDuplicate={onDuplicate}
          onCopy={onCopy}
          onPaste={onPaste}
          onDelete={(ids) => {
            const res = removeComponentsCommand(document, editPageId, ids);
            onApplyDocument(res.document, { label: copy.canvas.layers.delete });
            onSelect([]);
            onAnnounce(interpolate(copy.canvas.stage.liveDeleted, { count: ids.length }));
          }}
          onAnnounce={onAnnounce}
        />
      ) : null}

      <div className={`${styles.stageBody} ${rulersEnabled ? styles.stageBodyRulers : ''}`}>
        {rulersEnabled ? <div className={styles.rulerCorner} aria-hidden="true" /> : null}
        {rulersEnabled ? (
          <div className={styles.rulerTop} aria-hidden="true">
            <div ref={topRulerTicksRef} className={styles.rulerTopTicks} style={{ width: deviceWidth * zoom }}>
              {Array.from({ length: Math.ceil(deviceWidth / 100) + 2 }, (_, i) => i * 100).map(
                (value) => (
                  <span
                    key={value}
                    className={styles.rulerTickX}
                    style={{ left: value * zoom }}
                  >
                    {value}
                  </span>
                ),
              )}
            </div>
          </div>
        ) : null}
        {rulersEnabled ? (
          <div className={styles.rulerLeft} aria-hidden="true">
            <div
              ref={leftRulerTicksRef}
              className={styles.rulerLeftTicks}
              style={{ height: artboardHeight * zoom }}
            >
              {Array.from({ length: Math.ceil(artboardHeight / 100) + 2 }, (_, i) => i * 100).map(
                (value) => (
                  <span
                    key={value}
                    className={styles.rulerTickY}
                    style={{ top: value * zoom }}
                  >
                    {value}
                  </span>
                ),
              )}
            </div>
          </div>
        ) : null}

        <div className={styles.viewportColumn}>

          <div
            ref={viewportRef}
            className={styles.stageViewport}
            role="region"
            tabIndex={0}
            aria-label={copy.canvas.stage.ariaLabel}
            onClickCapture={handleClickCapture}
            onPointerDownCapture={(event) => {
              const target = event.target as HTMLElement | null;
              if (!target?.closest('[data-canvas-ui="true"]')) return;
              suppressClickRef.current = true;
              const clear = () => {
                window.removeEventListener('pointerup', clear);
                window.removeEventListener('pointercancel', clear);
                window.setTimeout(() => {
                  suppressClickRef.current = false;
                }, 150);
              };
              window.addEventListener('pointerup', clear);
              window.addEventListener('pointercancel', clear);
            }}
            onDoubleClick={handleDoubleClick}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredNodeId(null)}
            onPointerDown={handleViewportPointerDown}
            onPointerMove={handleViewportPointerMove}
            onPointerUp={handleViewportPointerUp}
            onPointerCancel={handleViewportPointerUp}
            onScroll={handleScroll}
          >
            <div
              className={styles.artboardSpacer}
              style={{
                width: deviceWidth * zoom,
                minHeight: Math.max(320, artboardHeight * zoom) + 48,
              }}
            >
              <div
                className={styles.artboardScaleBox}
                style={{
                  width: deviceWidth,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                }}
              >
                <div
                  ref={artboardInnerRef}
                  className={`${styles.artboardInner} ${mode === 'edit' ? editorStyles.artboardEditing : ''}`}
                  data-canvas-artboard="true"
                >
                  <AppRenderer
                    document={document}
                    pageId={activePageId}
                    mode={mode}
                    embedded={true}
                    previewWidth={deviceWidth}
                    recordsByNode={recordsByNode}
                    countsByCollection={countsByCollection}
                    navigation={
                      mode === 'preview'
                        ? { mode: 'preview', onNavigate: onPreviewNavigate }
                        : { mode: 'edit' }
                    }
                    form={{ mode: 'preview' }}
                    onPreviewSubmit={onPreviewFormSubmit}
                    editingNodeId={mode === 'edit' ? editingNodeId : null}
                    onInlineEditChange={(nodeId: string, value: string) =>
                      onInlineChange(nodeId, value)
                    }
                    onInlineEditCommit={() => onInlineCommit()}
                    onInlineEditCancel={() => onInlineCancel()}
                  />

                  {mode === 'edit' && gridEnabled ? (
                    <div className={styles.gridOverlay} aria-hidden="true" />
                  ) : null}

                  {mode === 'edit' ? (
                    <div className={styles.overlayLayer} aria-hidden="false">
                      {dropIndicator ? (
                        <div
                          className={
                            dropIndicator.kind === 'inside'
                              ? styles.dropInsideBox
                              : styles.dropIndicatorLine
                          }
                          style={{
                            left: dropIndicator.rect.left,
                            top: dropIndicator.rect.top,
                            width: dropIndicator.rect.width,
                            height: dropIndicator.rect.height,
                          }}
                          data-canvas-ui="true"
                          aria-hidden="true"
                        />
                      ) : null}

                      {selectedNodeIds.map((id) => {
                        const r = rectMap[id];
                        if (!r) return null;
                        return (
                          <div
                            key={`sel-${id}`}
                            className={styles.selectionOutlineBox}
                            style={{ left: r.left, top: r.top, width: r.width, height: r.height }}
                            aria-hidden="true"
                          />
                        );
                      })}

                      {showHandles && primaryNode && primaryRect && !primaryNode.locked ? (
                        <>
                          <CanvasNodeDragHandle
                            node={primaryNode}
                            rect={primaryRect}
                            zoom={zoom}
                          />
                          <ResizeHandles
                            node={primaryNode}
                            rect={primaryRect}
                            document={document}
                            editPageId={editPageId}
                            pageNodes={pageNodes}
                            breakpoint={breakpoint}
                            zoom={zoom}
                            snapEnabled={snapEnabled}
                            snapSize={snapSize}
                            onApplyDocument={onApplyDocument}
                            onBeginTransaction={onBeginTransaction}
                            onEndTransaction={onEndTransaction}
                            onAnnounce={onAnnounce}
                          />
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {marquee ? (
        <div
          className={styles.marqueeBox}
          style={{
            left: marquee.left,
            top: marquee.top,
            width: marquee.width,
            height: marquee.height,
          }}
          aria-hidden="true"
        />
      ) : null}

      {activeContextMenu ? (
        <CanvasContextMenu
          position={activeContextMenu}
          document={document}
          editPageId={editPageId}
          pageNodes={pageNodes}
          selectedNodeIds={selectedNodeIds}
          onClose={() => setContextMenu(null)}
          onApplyDocument={onApplyDocument}
          onPositionModeChange={onPositionModeChange}
          onDuplicate={onDuplicate}
          onCopy={onCopy}
          onPaste={onPaste}
          onSelect={onSelect}
          onAnnounce={onAnnounce}
        />
      ) : null}
    </div>
  );
}

function findDomNode(root: HTMLElement, id: string): HTMLElement | null {
  const all = root.querySelectorAll<HTMLElement>('[data-node-id]');
  for (const el of all) {
    if (el.getAttribute('data-node-id') === id) return el;
  }
  return null;
}

interface SelectionToolbarProps {
  document: AppDocumentV2;
  editPageId: string;
  pageNodes: CanvasNode[];
  selectedNodeIds: string[];
  primaryNode: CanvasNode | null;
  breakpoint: Breakpoint;
  onSelect: (ids: string[], primaryId?: string | null) => void;
  onApplyDocument: (
    doc: AppDocumentV2,
    options?: { label?: string; coalesceKey?: string; skipHistory?: boolean },
  ) => void;
  onPositionModeChange: (ids: string[], positioned: boolean) => void;
  onDuplicate: (ids: string[]) => void;
  onCopy: (ids: string[]) => void;
  onPaste: () => void;
  onDelete: (ids: string[]) => void;
  onAnnounce: (message: string) => void;
}

function SelectionToolbar({
  document,
  editPageId,
  pageNodes,
  selectedNodeIds,
  primaryNode,
  breakpoint,
  onSelect,
  onApplyDocument,
  onPositionModeChange,
  onDuplicate,
  onCopy,
  onPaste,
  onDelete,
  onAnnounce,
}: SelectionToolbarProps) {
  if (!primaryNode) return null;
  const meta = COMPONENT_META[primaryNode.type];
  const appearance = resolveAppearanceAtBreakpoint(primaryNode, breakpoint);
  const positioned = Boolean(appearance.frame.positioned);
  const ids = selectedNodeIds.filter((id) => findNodeById(pageNodes, id));

  return (
    <div
      className={styles.selectionBar}
      role="toolbar"
      aria-label={copy.canvas.stage.selectionBarLabel}
      data-testid="selection-toolbar"
      data-canvas-ui="true"
    >
      <span className={styles.selectionLabel}>
        <PaletteIcon name={meta.icon} size={14} />
        <strong>{ids.length > 1 ? interpolate(copy.canvas.stage.multiSelected, { count: ids.length }) : meta.label}</strong>
      </span>
      <button
        type="button"
        className={`${styles.barBtn} ${positioned ? styles.barBtnActive : ''}`}
        aria-pressed={positioned}
        title={positioned ? copy.canvas.stage.makeFlow : copy.canvas.stage.makeFree}
        onClick={() => onPositionModeChange(ids, !positioned)}
      >
        {positioned ? <Rows3 size={14} /> : <MoveHorizontal size={14} />}
        <span>{positioned ? copy.canvas.stage.makeFlow : copy.canvas.stage.positionFree}</span>
      </button>
      {ids.length >= 2 && ids.length <= 30 ? (
        <span className={styles.barGroup} role="group" aria-label={copy.canvas.stage.alignGroup}>
          {(
            [
              ['left', AlignLeft, copy.canvas.stage.alignLeft],
              ['centerX', AlignCenter, copy.canvas.stage.alignCenterX],
              ['right', AlignRight, copy.canvas.stage.alignRight],
              ['top', MoveVertical, copy.canvas.stage.alignTop],
              ['middleY', AlignCenter, copy.canvas.stage.alignMiddleY],
              ['bottom', ArrowDown, copy.canvas.stage.alignBottom],
            ] as const
          ).map(([mode, Icon, label]) => (
            <button
              key={mode}
              type="button"
              className={styles.barIconBtn}
              title={label}
              aria-label={label}
              onClick={() =>
                onApplyDocument(alignComponentsCommand(document, editPageId, ids, mode), {
                  label: copy.canvas.stage.alignGroup,
                })
              }
            >
              <Icon size={14} />
            </button>
          ))}
        </span>
      ) : null}
      {positioned ? (
        <span className={styles.barGroup} role="group" aria-label={copy.canvas.stage.positionFree}>
          <button
            type="button"
            className={styles.barIconBtn}
            aria-label={copy.canvas.stage.nudgeLeft}
            title={copy.canvas.stage.nudgeLeft}
            onClick={() =>
              onApplyDocument(
                nudgeComponentsCommand(document, editPageId, ids, -8, 0, breakpoint),
                { coalesceKey: 'nudge-btn' },
              )
            }
          >
            ←
          </button>
          <button
            type="button"
            className={styles.barIconBtn}
            aria-label={copy.canvas.stage.nudgeRight}
            title={copy.canvas.stage.nudgeRight}
            onClick={() => onApplyDocument(nudgeComponentsCommand(document, editPageId, ids, 8, 0, breakpoint), { coalesceKey: 'nudge-btn' })}
          >
            →
          </button>
        </span>
      ) : null}
      <button
        type="button"
        className={styles.barIconBtn}
        aria-label={copy.canvas.layers.moveUp}
        title={copy.canvas.layers.moveUp}
        onClick={() => {
          let next = document;
          for (const id of ids) next = reorderComponentCommand(next, editPageId, id, 'up');
          onApplyDocument(next, { label: copy.canvas.layers.moveUp });
        }}
      >
        <ArrowUp size={14} />
      </button>
      <button
        type="button"
        className={styles.barIconBtn}
        aria-label={copy.canvas.layers.moveDown}
        title={copy.canvas.layers.moveDown}
        onClick={() => {
          let next = document;
          for (const id of ids) next = reorderComponentCommand(next, editPageId, id, 'down');
          onApplyDocument(next, { label: copy.canvas.layers.moveDown });
        }}
      >
        <ArrowDown size={14} />
      </button>
      <button type="button" className={styles.barIconBtn} aria-label={copy.canvas.stage.copy} title={copy.canvas.stage.copy} onClick={() => onCopy(ids)}>
        <Copy size={14} />
      </button>
      <button type="button" className={styles.barIconBtn} aria-label={copy.canvas.stage.paste} title={copy.canvas.stage.paste} onClick={onPaste}>
        <CopyPlus size={14} />
      </button>
      <button type="button" className={styles.barIconBtn} aria-label={copy.canvas.layers.duplicate} title={copy.canvas.layers.duplicate} onClick={() => onDuplicate(ids)}>
        <Columns3 size={14} />
      </button>
      <button
        type="button"
        className={styles.barIconBtn}
        aria-label={copy.canvas.layers.wrapInStack}
        title={copy.canvas.layers.wrapInStack}
        onClick={() => {
          const res = wrapComponentsCommand(document, editPageId, ids, 'stack');
          if (res.ok) {
            onApplyDocument(res.document, { label: copy.canvas.layers.wrapInStack });
            onSelect(res.affectedIds, res.affectedIds[0]);
            onAnnounce(copy.canvas.messages.grouped);
          } else {
            onAnnounce(res.reason);
          }
        }}
      >
        <Package size={14} />
      </button>
      <button
        type="button"
        className={styles.barIconBtn}
        aria-label={primaryNode.hidden ? copy.canvas.layers.show : copy.canvas.layers.hide}
        title={primaryNode.hidden ? copy.canvas.layers.show : copy.canvas.layers.hide}
        onClick={() =>
          onApplyDocument(toggleNodeFlagsCommand(document, editPageId, ids, 'hidden'), {
            label: copy.canvas.layers.hide,
          })
        }
      >
        {primaryNode.hidden ? <Eye size={14} /> : <EyeOff size={14} />}
      </button>
      <button
        type="button"
        className={styles.barIconBtn}
        aria-label={primaryNode.locked ? copy.canvas.layers.unlock : copy.canvas.layers.lock}
        title={primaryNode.locked ? copy.canvas.layers.unlock : copy.canvas.layers.lock}
        onClick={() =>
          onApplyDocument(toggleNodeFlagsCommand(document, editPageId, ids, 'locked'), {
            label: copy.canvas.layers.lock,
          })
        }
      >
        {primaryNode.locked ? <Lock size={14} /> : <Unlock size={14} />}
      </button>
      <button
        type="button"
        className={`${styles.barIconBtn} ${styles.dangerBtn}`}
        aria-label={copy.canvas.layers.delete}
        title={copy.canvas.layers.delete}
        onClick={() => onDelete(ids)}
      >
        <Trash2 size={14} />
      </button>

    </div>
  );
}



function CanvasNodeDragHandle({
  node,
  rect,
  zoom,
}: {
  node: CanvasNode;
  rect: RectGeometry;
  zoom: number;
}) {
  const dragData: CanvasDragData = {
    source: 'canvas',
    nodeId: node.id,
    label: COMPONENT_META[node.type].label,
  };
  const { attributes, listeners, setActivatorNodeRef, isDragging } = useDraggable({
    id: `canvas:${node.id}`,
    data: dragData,
  });

  const style: CSSProperties = {
    position: 'absolute',
    left: Math.max(0, rect.left),
    top: Math.max(0, rect.top - 28 / zoom),
    height: 24 / zoom,
    minWidth: 40 / zoom,
    fontSize: 12 / zoom,
    paddingLeft: 8 / zoom,
    paddingRight: 8 / zoom,
    display: 'flex',
    alignItems: 'center',
    gap: 6 / zoom,
    // The overlay layer is pointer-events:none; interactive handles opt back in.
    pointerEvents: 'auto',
  };

  return (
    <div
      style={style}
      data-canvas-ui="true"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={interpolate(copy.canvas.stage.nodeDragHandleLabel, {
          name: COMPONENT_META[node.type].label,
        })}
        title={interpolate(copy.canvas.stage.nodeDragHandleLabel, {
          name: COMPONENT_META[node.type].label,
        })}
        {...attributes}
        {...listeners}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6 / zoom,
          background: 'var(--canvas-badge-bg)',
          color: 'var(--canvas-badge-fg)',
          border: 0,
          borderRadius: 4 / zoom,
          cursor: 'grab',
          height: '100%',
          padding: `0 ${6 / zoom}px`,
          opacity: isDragging ? 0.5 : 1,
          touchAction: 'none',
        }}
      >
        <GripVertical size={14 / zoom} />
      </button>
    </div>
  );
}

type HandleDir = 'nw' | 'ne' | 'sw' | 'se' | 'e' | 's';

function ResizeHandles({
  node,
  rect,
  document,
  editPageId,
  pageNodes,
  breakpoint,
  zoom,
  snapEnabled,
  snapSize,
  onApplyDocument,
  onBeginTransaction,
  onEndTransaction,
  onAnnounce,
}: {
  node: CanvasNode;
  rect: RectGeometry;
  document: AppDocumentV2;
  editPageId: string;
  pageNodes: CanvasNode[];
  breakpoint: Breakpoint;
  zoom: number;
  snapEnabled: boolean;
  snapSize: number;
  onApplyDocument: (
    doc: AppDocumentV2,
    options?: { label?: string; coalesceKey?: string; skipHistory?: boolean },
  ) => void;
  onBeginTransaction: (label?: string) => void;
  onEndTransaction: () => void;
  onAnnounce: (message: string) => void;
}) {
  const gestureRef = useRef<{
    handle: HandleDir;
    startClientX: number;
    startClientY: number;
    startFrame: NodeFrame;
    startRectWidth: number;
    startRectHeight: number;
    parentLogicalWidth: number;
    parentIsGrid: boolean;
    parentColumns: number;
    pointerId: number;
  } | null>(null);
  const [active, setActive] = useState<HandleDir | null>(null);

  const positions: Record<HandleDir, { left: number; top: number; cursor: string }> = {
    nw: { left: rect.left, top: rect.top, cursor: 'nwse-resize' },
    ne: { left: rect.left + rect.width, top: rect.top, cursor: 'nesw-resize' },
    sw: { left: rect.left, top: rect.top + rect.height, cursor: 'nesw-resize' },
    se: { left: rect.left + rect.width, top: rect.top + rect.height, cursor: 'nwse-resize' },
    e: { left: rect.left + rect.width, top: rect.top + rect.height / 2, cursor: 'ew-resize' },
    s: { left: rect.left + rect.width / 2, top: rect.top + rect.height, cursor: 'ns-resize' },
  };

  const onDown = (handle: HandleDir, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (node.locked) return;
    event.preventDefault();
    event.stopPropagation();
    const artboard = event.currentTarget.closest<HTMLElement>('[data-canvas-artboard="true"]');
    const parentNodeId = findNodeLocation(pageNodes, node.id)?.parent?.id ?? null;
    const parentEl = parentNodeId && artboard ? findDomNode(artboard, parentNodeId) : artboard;
    const parentCs = parentEl ? window.getComputedStyle(parentEl) : null;
    const borderX =
      parentCs
        ? (Number.parseFloat(parentCs.borderLeftWidth || '0') || 0) +
          (Number.parseFloat(parentCs.borderRightWidth || '0') || 0)
        : 0;
    const parentLogicalWidth = parentEl
      ? Math.max(40, (parentEl.getBoundingClientRect().width / zoom) - borderX)
      : 1000;
    const appearance = resolveAppearanceAtBreakpoint(node, breakpoint);
    const parentLoc = parentNodeId ? findNodeLocation(pageNodes, parentNodeId) : null;

    onBeginTransaction(copy.canvas.stage.resizeHandleLabel);
    event.currentTarget.setPointerCapture(event.pointerId);
    gestureRef.current = {
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startFrame: { ...appearance.frame },
      startRectWidth: rect.width,
      startRectHeight: rect.height,
      parentLogicalWidth,
      parentIsGrid: parentLoc?.node.type === 'grid',
      parentColumns: parentLoc?.node.type === 'grid' ? parentLoc.node.style?.columns ?? 1 : 12,
      pointerId: event.pointerId,
    };
    setActive(handle);
  };

  const onMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== event.pointerId) return;
    event.preventDefault();
    const dx = (event.clientX - g.startClientX) / zoom;
    const dy = (event.clientY - g.startClientY) / zoom;
    const snap = (v: number) =>
      snapEnabled ? Math.round(v / snapSize) * snapSize : Math.round(v);

    if (g.startFrame.positioned) {
      const startW = g.startFrame.width ?? g.startRectWidth;
      const startH = g.startFrame.height ?? g.startRectHeight;
      const startX = g.startFrame.x ?? 0;
      const startY = g.startFrame.y ?? 0;
      let width = startW;
      let height = startH;
      let x = startX;
      let y = startY;

      if (g.handle.includes('e')) width = Math.max(24, snap(startW + dx));
      if (g.handle.includes('w')) {
        const w = Math.max(24, snap(startW - dx));
        x = startX + (startW - w);
        width = w;
      }
      if (g.handle === 's') height = Math.max(16, snap(startH + dy));
      if (g.handle.startsWith('n')) {
        const h = Math.max(16, snap(startH - dy));
        y = startY + (startH - h);
        height = h;
      }
      const patch: Partial<NodeFrame> = {
        width,
        x,
        ...(g.handle.startsWith('n') ? { y } : {}),
      };
      if (g.handle === 's' || g.handle.startsWith('n') || startFrameHasHeight(g.startFrame)) {
        patch.height = height;
      }
      onApplyDocument(
        updateNodeFrameCommand(document, editPageId, [node.id], patch, breakpoint),
        { skipHistory: true },
      );
      return;
    }

    // Flow node resizing: horizontal adjusts widthPercent (or grid span), vertical adjusts height.
    const handleDir: string = g.handle;
    const horizontal = handleDir === 'e' || handleDir === 'w';
    const deltaX = handleDir === 'w' ? -dx : dx;
    if (g.parentIsGrid) {
      const spanStart = g.startFrame.span ?? 1;
      const colWidth = g.parentLogicalWidth / Math.max(1, g.parentColumns);
      const span = Math.max(1, Math.min(12, Math.round(spanStart + deltaX / colWidth)));
      onApplyDocument(
        updateNodeFrameCommand(document, editPageId, [node.id], { span }, breakpoint),
        { skipHistory: true },
      );
    } else if (horizontal) {
      const startPct =
        g.startFrame.widthPercent ??
        (g.startRectWidth / Math.max(1, g.parentLogicalWidth)) * 100;
      const pct = Math.max(5, Math.min(100, Math.round(((startPct + (deltaX / g.parentLogicalWidth) * 100)) * 10) / 10));
      onApplyDocument(
        updateNodeFrameCommand(document, editPageId, [node.id], { widthPercent: pct }, breakpoint),
        { skipHistory: true },
      );
    }
    if (g.handle === 's') {
      const h = Math.max(16, snap(g.startRectHeight + dy));
      onApplyDocument(
        updateNodeFrameCommand(document, editPageId, [node.id], { height: h }, breakpoint),
        { skipHistory: true },
      );
    }
  };

  const onUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!gestureRef.current) return;
    gestureRef.current = null;
    setActive(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    onEndTransaction();
    onAnnounce(copy.canvas.stage.liveResized);
  };

  const resetAuto = (event: React.MouseEvent, handle: HandleDir) => {
    event.preventDefault();
    event.stopPropagation();
    const patch: Partial<NodeFrame> =
      handle === 'e' ? { widthPercent: undefined } : { height: undefined };
    onApplyDocument(updateNodeFrameCommand(document, editPageId, [node.id], patch, breakpoint));
  };

  const size = 12 / zoom;
  return (
    <div data-canvas-ui="true" style={{ pointerEvents: 'auto' }}>
      {(Object.keys(positions) as HandleDir[]).map((handle) => {
        const pos = positions[handle];
        return (
          <button
            key={handle}
            type="button"
            aria-label={interpolate(copy.canvas.stage.resizeHandleLabel, {
              name: COMPONENT_META[node.type].label,
            })}
            title={copy.canvas.inspector.autoHeightButton}
            data-handle-dir={handle}
            onPointerDown={(event) => onDown(handle, event)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onDoubleClick={(event) => resetAuto(event, handle)}
            onClick={(event) => event.stopPropagation()}
            style={{
              position: 'absolute',
              left: pos.left,
              top: pos.top,
              width: size,
              height: size,
              transform: 'translate(-50%, -50%)',
              cursor: pos.cursor,
              background: active === handle ? 'var(--canvas-selection)' : 'var(--canvas-handle-bg)',
              border: `${Math.max(1, 1.5 / zoom)}px solid var(--canvas-handle-border)`,
              borderRadius: 2,
              padding: 0,
              zIndex: 20,
              touchAction: 'none',
            }}
          />
        );
      })}
    </div>
  );
}

function startFrameHasHeight(frame: NodeFrame): boolean {
  return frame.height !== undefined;
}

interface ContextMenuProps {
  position: { x: number; y: number; nodeId: string | null };
  document: AppDocumentV2;
  editPageId: string;
  pageNodes: CanvasNode[];
  selectedNodeIds: string[];
  onClose: () => void;
  onApplyDocument: (doc: AppDocumentV2, options?: { label?: string }) => void;
  onPositionModeChange: (ids: string[], positioned: boolean) => void;
  onDuplicate: (ids: string[]) => void;
  onCopy: (ids: string[]) => void;
  onPaste: () => void;
  onSelect: (ids: string[]) => void;
  onAnnounce: (message: string) => void;
}

function CanvasContextMenu({
  position,
  document,
  editPageId,
  pageNodes,
  selectedNodeIds,
  onClose,
  onApplyDocument,
  onPositionModeChange,
  onDuplicate,
  onCopy,
  onPaste,
  onSelect,
  onAnnounce,
}: ContextMenuProps) {
  const ids = selectedNodeIds.filter((id) => findNodeById(pageNodes, id));
  const hasNode = ids.length > 0;
  const firstNode = ids[0] ? findNodeById(pageNodes, ids[0]) : undefined;

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  return (
    <div
      className={styles.contextMenu}
      style={{ left: position.x, top: position.y }}
      role="menu"
      aria-label={copy.canvas.stage.contextMenuLabel}
      data-canvas-context-menu="true"
      data-canvas-ui="true"
      onClick={(event) => event.stopPropagation()}
    >
      <button type="button" role="menuitem" className={styles.contextItem} onClick={() => run(() => onCopy(ids))} disabled={!hasNode}>
        {copy.canvas.stage.copy}
      </button>
      <button type="button" role="menuitem" className={styles.contextItem} onClick={() => run(onPaste)}>
        {copy.canvas.stage.paste}
      </button>
      <button type="button" role="menuitem" className={styles.contextItem} onClick={() => run(() => onDuplicate(ids))} disabled={!hasNode}>
        {copy.canvas.layers.duplicate}
      </button>
      <button
        type="button"
        role="menuitem"
        className={styles.contextItem}
        onClick={() =>
          run(() => {
            onApplyDocument(reorderComponentCommand(document, editPageId, ids[0]!, 'up'));
          })
        }
        disabled={!hasNode}
      >
        {copy.canvas.layers.moveUp}
      </button>
      <button
        type="button"
        role="menuitem"
        className={styles.contextItem}
        onClick={() => run(() => onApplyDocument(reorderComponentCommand(document, editPageId, ids[0]!, 'down')))}
        disabled={!hasNode}
      >
        {copy.canvas.layers.moveDown}
      </button>
      <button
        type="button"
        role="menuitem"
        className={styles.contextItem}
        onClick={() =>
          run(() => {
            if (!firstNode) return;
            onPositionModeChange(ids, !firstNode.frame?.positioned);
          })
        }
        disabled={!hasNode}
      >
        {firstNode?.frame?.positioned ? copy.canvas.stage.makeFlow : copy.canvas.stage.makeFree}
      </button>
      <button
        type="button"
        role="menuitem"
        className={styles.contextItem}
        onClick={() =>
          run(() => {
            const res = wrapComponentsCommand(document, editPageId, ids, 'stack');
            if (res.ok) {
              onApplyDocument(res.document, { label: copy.canvas.layers.wrapInStack });
              onSelect(res.affectedIds);
              onAnnounce(copy.canvas.messages.grouped);
            } else onAnnounce(res.reason);
          })
        }
        disabled={!hasNode}
      >
        {copy.canvas.layers.wrapInStack}
      </button>
      <button
        type="button"
        role="menuitem"
        className={`${styles.contextItem} ${styles.dangerText}`}
        onClick={() =>
          run(() => {
            const res = removeComponentsCommand(document, editPageId, ids);
            onApplyDocument(res.document, { label: copy.canvas.layers.delete });
            onSelect([]);
            onAnnounce(copy.canvas.messages.deleted);
          })
        }
        disabled={!hasNode}
      >
        {copy.canvas.layers.delete}
      </button>
      {isContainerComponentType(firstNode?.type ?? '') ? (
        <p className={styles.contextHint}>{copy.canvas.inspector.addTabChildHint}</p>
      ) : null}
    </div>
  );
}
