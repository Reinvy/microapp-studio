'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type {
  DragEndEvent,
  DragMoveEvent,
  DragOverEvent,
  DragStartEvent,
} from '@dnd-kit/core';
import {
  Database,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog.client';
import { Sheet } from '@/components/ui/Sheet.client';
import { cx } from '@/components/ui/cx';
import { actionErrorMessage } from '@/lib/action-copy';
import { copy, interpolate } from '@/lib/copy';
import type { AppDocumentV2, DocumentTheme, Field } from '@/modules/apps/document';
import { validateDocument, validateForPublish } from '@/modules/apps/document';
import type { CanvasNode, ComponentType } from '@/modules/apps/node-schema';
import { isContainerComponentType } from '@/modules/apps/node-schema';
import type { EditorDevice } from '@/modules/apps/editor-state';
import {
  canRedo,
  canUndo,
  createEditorState,
  editorReducer,
  MAX_SAVE_RETRIES,
  RETRY_DELAYS_MS,
} from '@/modules/apps/editor-state';
import {
  addPageToDocument,
  deletePageFromDocument,
  duplicateComponentsCommand,
  duplicatePageInDocument,
  extractTopSelectedNodes,
  findAncestorFormNode,
  insertComponentAt,
  insertPresetAt,
  moveComponentsCommand,
  movePositionedComponentsCommand,
  nudgeComponentsCommand,
  pasteComponentsCommand,
  removeComponentsCommand,
  reorderPageInDocument,
  resolveInsertLocation,
  setPositionModeCommand,
  subtreeContainsForm,
  updateDocumentThemeCommand,
  updateNodePropsCommand,
} from '@/modules/canvas/commands';
import { createFieldNodeFromField, createNode } from '@/modules/canvas/factories';
import { sampleRecordsForCollection } from '@/modules/canvas/sample-data';
import { resolveAppearanceAtBreakpoint } from '@/modules/canvas/style';
import {
  countNodes,
  findNodeById,
  findNodeLocation,
  insertNodesAt,
} from '@/modules/canvas/tree';
import { CanvasStage } from '@/components/studio/editor/CanvasStage.client';
import { CollectionsManager } from '@/components/studio/editor/CollectionsManager.client';
import { ComponentPalette } from '@/components/studio/editor/ComponentPalette.client';
import { EditorTopbar } from '@/components/studio/editor/EditorTopbar.client';
import { InspectorPanel } from '@/components/studio/editor/InspectorPanel.client';
import type { InspectorTab } from '@/components/studio/editor/InspectorPanel.client';
import { LayersPanel } from '@/components/studio/editor/LayersPanel.client';
import { PublishReview } from '@/components/studio/editor/PublishReview.client';
import type { PublishSuccessData } from '@/components/studio/editor/PublishReview.client';
import { ShortcutsDialog } from '@/components/studio/editor/ShortcutsDialog.client';
import {
  scrollIntoViewSafe,
  useMediaQuery,
  useReducedMotion,
} from '@/components/studio/editor/hooks';
import {
  measurePositionsForNodes,
  resolveDropTargetAtPoint,
} from '@/components/studio/editor/stage-geometry';
import {
  breakpointForDevice,
  DEVICE_WIDTHS,
  readActionIssues,
} from '@/components/studio/editor/types';
import type {
  CanvasDragData,
  DropIndicator,
  LeftTab,
  ServerIssueItem,
} from '@/components/studio/editor/types';
import { publishAppAction, reloadDraftAction, saveDraftAction } from './actions';
import styles from './editor.module.css';

type PresetKey = Parameters<typeof insertPresetAt>[1];

interface ResolvedDrop {
  targetParentId: string | null;
  index: number;
  slot?: string;
  indicator: DropIndicator | null;
}

type MobileSheetState =
  | { side: 'left'; tab: LeftTab }
  | { side: 'inspector' }
  | null;

export interface EditorClientProps {
  appId: string;
  initialName: string;
  initialDocument: AppDocumentV2;
  initialRevision: number;
  initialSlug: string | null;
  initialStatus: 'draft' | 'published';
}

const MAX_COMPONENTS = 200;

function pointerPositionFromEvent(event: {
  activatorEvent: Event;
  delta: { x: number; y: number };
}): { x: number; y: number } | null {
  const activator = event.activatorEvent;
  if (activator instanceof MouseEvent) {
    return { x: activator.clientX + event.delta.x, y: activator.clientY + event.delta.y };
  }
  return null;
}

function draggingPositionedNodes(
  ids: string[],
  state: { device: EditorDevice; editPageId: string },
  doc: AppDocumentV2,
): boolean {
  const page = doc.pages.find((p) => p.id === state.editPageId) ?? doc.pages[0];
  if (!page) return false;
  const breakpoint = breakpointForDevice(state.device);
  return ids.every((id) => {
    const node = findNodeById(page.nodes, id);
    return Boolean(
      node &&
        !node.locked &&
        resolveAppearanceAtBreakpoint(node, breakpoint).frame.positioned,
    );
  });
}

export function EditorClient({
  appId,
  initialName,
  initialDocument,
  initialRevision,
  initialSlug,
  initialStatus,
}: EditorClientProps) {
  const router = useRouter();
  const [state, dispatch] = useReducer(
    editorReducer,
    {
      name: initialName,
      document: initialDocument,
      serverRevision: initialRevision,
      slug: initialSlug,
      status: initialStatus,
    },
    createEditorState,
  );

  const previewPageDefault =
    initialDocument.pages.find((page) => page.path === '')?.id ?? initialDocument.pages[0]?.id ?? '';
  const [editBeforeInline, setEditBeforeInline] = useState<AppDocumentV2 | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [previewPageId, setPreviewPageId] = useState<string>(previewPageDefault);
  const [previewRowsByCollection, setPreviewRowsByCollection] = useState<
    Record<string, Array<{ id: string; data: Record<string, unknown> }>>
  >({});

  const [leftTab, setLeftTab] = useState<LeftTab>('insert');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('content');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<MobileSheetState>(null);

  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [manualZoom, setManualZoom] = useState(0.8);
  const [viewportWidth, setViewportWidth] = useState(900);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [gridEnabled, setGridEnabled] = useState(false);
  const [rulersEnabled, setRulersEnabled] = useState(true);

  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);
  const [dragLabel, setDragLabel] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [clipboardCount, setClipboardCount] = useState(0);

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishConflict, setPublishConflict] = useState(false);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [serverIssues, setServerIssues] = useState<ServerIssueItem[]>([]);
  const [publishedResult, setPublishedResult] = useState<PublishSuccessData | null>(null);

  const [conflictDialogOpen, setConflictDialogOpen] = useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [localRecovery, setLocalRecovery] = useState<{
    document: AppDocumentV2;
    name: string;
  } | null>(null);

  const isDesktop = useMediaQuery('(min-width: 1200px)');
  const isTabletUp = useMediaQuery('(min-width: 768px)');
  const reducedMotion = useReducedMotion();

  const stateRef = useRef(state);
  const docRef = useRef(state.document);
  const nameRef = useRef(state.name);
  const revisionRef = useRef(state.serverRevision);
  const savedDocRef = useRef(state.savedDocument);
  const savedNameRef = useRef(state.savedName);

  useLayoutEffect(() => {
    stateRef.current = state;
    docRef.current = state.document;
    nameRef.current = state.name;
    revisionRef.current = state.serverRevision;
    savedDocRef.current = state.savedDocument;
    savedNameRef.current = state.savedName;
  }, [state]);

  const initialSnapshotRef = useRef({
    revision: initialRevision,
    document: initialDocument,
    name: initialName,
  });
  const artboardRef = useRef<HTMLElement | null>(null);
  const clipboardRef = useRef<CanvasNode[]>([]);
  const zoomRef = useRef(0.8);
  const dragStateRef = useRef<{
    data: CanvasDragData;
    movingIds: string[];
    startPoint: { x: number; y: number } | null;
  } | null>(null);

  const mountedRef = useRef(true);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const backupTimerRef = useRef<number | null>(null);
  const announceTimerRef = useRef<number | null>(null);

  const backupKey = `microapp-draft-v2:${appId}`;

  const currentPage = state.document.pages.find((page) => page.id === state.editPageId) ?? state.document.pages[0];
  const pageNodes = useMemo<readonly CanvasNode[]>(() => currentPage?.nodes ?? [], [currentPage]);

  const deviceWidth = DEVICE_WIDTHS[state.device];
  const fitZoom = Math.min(1, Math.max(0.15, viewportWidth / deviceWidth));
  const zoom = zoomMode === 'fit' ? fitZoom : manualZoom;
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  });

  const isPreview = state.mode === 'preview';
  const hasUnsavedChanges =
    state.document !== state.savedDocument ||
    (state.name.trim().length > 0 && state.name !== state.savedName) ||
    state.saveStatus === 'saving' ||
    state.saveStatus === 'conflict';

  const announce = useCallback((message: string) => {
    setAnnouncement(message);
    if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current);
    announceTimerRef.current = window.setTimeout(() => setAnnouncement(''), 3200);
  }, []);

  const safelyClearBackup = useCallback(() => {
    try {
      window.localStorage.removeItem(backupKey);
    } catch {
      // Storage unavailable (private mode/quota) — backup is best-effort.
    }
  }, [backupKey]);

  const downloadJsonBackup = useCallback(() => {
    try {
      const payload = JSON.stringify(
        {
          name: nameRef.current,
          serverRevision: revisionRef.current,
          document: docRef.current,
          exportedAt: new Date().toISOString(),
        },
        null,
        2,
      );
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = `microapp-${appId}.json`;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      announce(copy.canvas.messages.downloadBackup);
    } catch {
      // Blob/anchor failure is non-fatal.
    }
  }, [announce, appId]);

  const applyDoc = useCallback(
    (
      nextDoc: AppDocumentV2,
      options: {
        label?: string;
        name?: string;
        coalesceKey?: string;
        coalesceWindowMs?: number;
        skipHistory?: boolean;
        selectedNodeIds?: string[];
        primarySelectedId?: string | null;
        editPageId?: string;
      } = {},
    ) => {
      docRef.current = nextDoc;
      dispatch({
        type: 'applyDocument',
        document: nextDoc,
        ...(options.name !== undefined ? { name: options.name } : {}),
        ...(options.label !== undefined ? { label: options.label } : {}),
        ...(options.coalesceKey !== undefined ? { coalesceKey: options.coalesceKey } : {}),
        ...(options.coalesceWindowMs !== undefined
          ? { coalesceWindowMs: options.coalesceWindowMs }
          : {}),
        ...(options.skipHistory !== undefined ? { skipHistory: options.skipHistory } : {}),
        ...(options.selectedNodeIds !== undefined
          ? { selectedNodeIds: options.selectedNodeIds }
          : {}),
        ...(options.primarySelectedId !== undefined
          ? { primarySelectedId: options.primarySelectedId }
          : {}),
        ...(options.editPageId !== undefined ? { editPageId: options.editPageId } : {}),
      });
    },
    [],
  );

  // ---------- Autosave engine ----------
  const waitForRetry = useCallback((ms: number) => {
    return new Promise<void>((resolve) => {
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        resolve();
      }, ms);
    });
  }, []);

  const runSaveCycle = useCallback(async (): Promise<boolean> => {
    let attempt = 0;
    for (let guard = 0; guard < 30; guard += 1) {
      if (stateRef.current.saveStatus === 'conflict') return false;
      const docToSave = docRef.current;
      const nameToSave = nameRef.current;
      const hasValidName = nameToSave.trim().length > 0;
      const isClean =
        docToSave === savedDocRef.current &&
        (!hasValidName || nameToSave === savedNameRef.current);
      if (isClean) return true;

      dispatch({ type: 'saveStarted' });
      const formData = new FormData();
      formData.set('appId', appId);
      formData.set('document', JSON.stringify(docToSave));
      formData.set('expectedRevision', String(revisionRef.current));
      if (hasValidName) formData.set('name', nameToSave.trim());

      let retryable = false;
      let retryMessage: string | null = null;
      try {
        const result = await saveDraftAction(formData);
        if (!mountedRef.current) return false;
        if (result.ok) {
          revisionRef.current = result.data.draftRevision;
          savedDocRef.current = docToSave;
          if (hasValidName) savedNameRef.current = nameToSave;
          dispatch({
            type: 'saveSucceeded',
            revision: result.data.draftRevision,
            document: docToSave,
            name: hasValidName ? nameToSave : savedNameRef.current,
          });
          attempt = 0;
          const cleanNow =
            docRef.current === docToSave &&
            (!nameRef.current.trim() ||
              nameRef.current === (hasValidName ? nameToSave : savedNameRef.current));
          if (cleanNow) {
            safelyClearBackup();
            return true;
          }
          continue;
        }

        if (result.code === 'CONFLICT') {
          dispatch({ type: 'saveFailed', conflict: true, message: actionErrorMessage('CONFLICT') });
          return false;
        }
        if (result.code === 'UNAUTHENTICATED') {
          dispatch({ type: 'saveFailed', message: actionErrorMessage('UNAUTHENTICATED') });
          router.replace(`/login?next=${encodeURIComponent(`/studio/${appId}`)}`);
          return false;
        }
        if (result.code === 'INTERNAL') {
          retryable = true;
          retryMessage = actionErrorMessage('INTERNAL');
        } else {
          dispatch({
            type: 'saveFailed',
            message: result.fieldErrors?.document ?? actionErrorMessage(result.code),
          });
          return false;
        }
      } catch {
        retryable = true;
        retryMessage = null;
      }

      if (retryable && mountedRef.current) {
        if (attempt < MAX_SAVE_RETRIES) {
          const delay = RETRY_DELAYS_MS[attempt] ?? 8000;
          attempt += 1;
          await waitForRetry(delay);
          if (!mountedRef.current) return false;
          continue;
        }
        dispatch({
          type: 'saveFailed',
          message: retryMessage ?? copy.canvas.topbar.saveError,
        });
        return false;
      }
    }
    return false;
  }, [appId, router, safelyClearBackup, waitForRetry]);

  const flushSave = useCallback(async (): Promise<boolean> => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    for (let outer = 0; outer < 6; outer += 1) {
      const docClean = docRef.current === savedDocRef.current;
      const nameClean = !nameRef.current.trim() || nameRef.current === savedNameRef.current;
      if (docClean && nameClean) return true;
      if (stateRef.current.saveStatus === 'conflict') return false;
      if (!inFlightRef.current) {
        inFlightRef.current = runSaveCycle().finally(() => {
          inFlightRef.current = null;
        });
      }
      const ok = await inFlightRef.current;
      if (!ok) return false;
      if (
        docRef.current === savedDocRef.current &&
        (!nameRef.current.trim() || nameRef.current === savedNameRef.current)
      ) {
        return true;
      }
    }
    return false;
  }, [runSaveCycle]);

  // Cleanup timers on unmount.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      if (backupTimerRef.current) window.clearTimeout(backupTimerRef.current);
      if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current);
    };
  }, []);

  // Debounced 800ms autosave on document/name changes.
  useEffect(() => {
    if (state.saveStatus === 'conflict') return;
    const dirty =
      state.document !== state.savedDocument ||
      (state.name.trim().length > 0 && state.name !== state.savedName);
    if (!dirty) return;
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void flushSave();
    }, 800);
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [state.document, state.name, state.savedDocument, state.savedName, state.saveStatus, flushSave]);

  // Debounced localStorage backup (600ms).
  useEffect(() => {
    const dirty = state.document !== state.savedDocument || state.name !== state.savedName;
    if (!dirty || state.saveStatus === 'saved') return;
    if (backupTimerRef.current) window.clearTimeout(backupTimerRef.current);
    backupTimerRef.current = window.setTimeout(() => {
      backupTimerRef.current = null;
      try {
        window.localStorage.setItem(
          backupKey,
          JSON.stringify({
            serverRevision: revisionRef.current,
            document: state.document,
            name: state.name,
            savedAt: new Date().toISOString(),
          }),
        );
      } catch {
        // ignore storage failures
      }
    }, 600);
    return () => {
      if (backupTimerRef.current) {
        window.clearTimeout(backupTimerRef.current);
        backupTimerRef.current = null;
      }
    };
  }, [
    state.document,
    state.name,
    state.savedDocument,
    state.savedName,
    state.saveStatus,
    backupKey,
  ]);

  // Detect local backup from a previous session (same server revision, different content).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(backupKey);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null) return;
      const record = parsed as { serverRevision?: unknown; document?: unknown; name?: unknown };
      const init = initialSnapshotRef.current;
      if (typeof record.serverRevision !== 'number' || record.serverRevision !== init.revision) {
        return;
      }
      const validated = validateDocument(record.document);
      if (!validated.ok) return;
      if (JSON.stringify(validated.document) === JSON.stringify(init.document)) {
        window.localStorage.removeItem(backupKey);
        return;
      }
      setLocalRecovery({
        document: validated.document,
        name: typeof record.name === 'string' ? record.name : init.name,
      });
    } catch {
      // ignore corrupted backup
    }
  }, [backupKey]);

  // Flush best-effort when tab becomes hidden and guard browser unload.
  useEffect(() => {
    const onVisibility = () => {
      if (window.document.visibilityState === 'hidden') void flushSave();
    };
    window.document.addEventListener('visibilitychange', onVisibility);
    return () => window.document.removeEventListener('visibilitychange', onVisibility);
  }, [flushSave]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  // ---------- Records / counts preview data (local deterministic sample + preview submissions) ----------
  const activePreviewPageId = state.document.pages.some((p) => p.id === previewPageId)
    ? previewPageId
    : (state.document.pages.find((p) => p.path === '')?.id ?? state.document.pages[0]?.id ?? '');

  const activeStagePage = isPreview
    ? (state.document.pages.find((p) => p.id === activePreviewPageId) ?? state.document.pages[0])
    : currentPage;

  const { recordsByNode, countsByCollection } = useMemo(() => {
    const records: Record<string, Array<{ id: string; data: Record<string, unknown> }>> = {};
    const counts: Record<string, number> = {};
    const collectionMap = new Map(state.document.collections.map((c) => [c.key, c]));
    const visit = (nodes: readonly CanvasNode[]): void => {
      for (const node of nodes) {
        if (node.type === 'records' && !node.hidden) {
          const collection = collectionMap.get(node.props.collectionKey);
          if (collection) {
            const submitted = previewRowsByCollection[collection.key] ?? [];
            const limit = Math.max(1, Math.min(50, node.props.limit));
            const sample = sampleRecordsForCollection(collection, limit).map((row) => ({
              id: row.id,
              data: row.data,
            }));
            const submittedRows = submitted
              .slice(-limit)
              .reverse()
              .map((row, index) => ({
                id: `preview-${collection.key}-${index}`,
                data: { ...(row.data as Record<string, unknown>) },
              }));
            records[node.id] = [...submittedRows, ...sample].slice(0, limit);
          }
        }
        if (
          node.type === 'stat' &&
          !node.hidden &&
          node.props.source !== 'manual' &&
          node.props.collectionKey &&
          collectionMap.has(node.props.collectionKey)
        ) {
          counts[node.props.collectionKey] =
            24 + (previewRowsByCollection[node.props.collectionKey]?.length ?? 0);
        }
        if (node.children.length > 0) visit(node.children);
      }
    };
    if (activeStagePage) visit(activeStagePage.nodes);
    return { recordsByNode: records, countsByCollection: counts };
  }, [activeStagePage, state.document.collections, previewRowsByCollection]);

  // ---------- Document mutation helpers ----------
  const handleNameChange = useCallback((name: string) => {
    nameRef.current = name;
    dispatch({ type: 'rename', name });
  }, []);

  const handleUndo = useCallback(() => {
    setEditingNodeId(null);
    dispatch({ type: 'undo' });
  }, []);

  const handleRedo = useCallback(() => {
    setEditingNodeId(null);
    dispatch({ type: 'redo' });
  }, []);

  const handleSelect = useCallback((ids: string[], primaryId?: string | null) => {
    dispatch({
      type: 'setSelection',
      nodeIds: ids,
      ...(primaryId !== undefined ? { primaryId } : {}),
    });
  }, []);

  const handleSelectPage = useCallback((pageId: string) => {
    setEditingNodeId(null);
    dispatch({ type: 'setEditPage', pageId });
  }, []);

  const handleRevealNode = useCallback(
    (id: string) => {
      const inner = artboardRef.current;
      if (!inner) return;
      const elements = inner.querySelectorAll<HTMLElement>('[data-node-id]');
      for (const el of elements) {
        if (el.getAttribute('data-node-id') === id) {
          scrollIntoViewSafe(el, reducedMotion);
          break;
        }
      }
    },
    [reducedMotion],
  );

  const handleTogglePreview = useCallback(() => {
    const mode = stateRef.current.mode;
    if (mode === 'edit') {
      setEditingNodeId(null);
      setPreviewPageId(stateRef.current.editPageId);
      setPreviewRowsByCollection({});
      setDropIndicator(null);
      dispatch({ type: 'setMode', mode: 'preview' });
    } else {
      dispatch({ type: 'setMode', mode: 'edit' });
    }
  }, []);

  const handleDeviceChange = useCallback((device: EditorDevice) => {
    dispatch({ type: 'setDevice', device });
  }, []);

  const handleThemeChange = useCallback(
    (theme: DocumentTheme) => {
      const doc = docRef.current;
      if (doc.theme === theme) return;
      applyDoc(updateDocumentThemeCommand(doc, theme), { label: copy.canvas.theme.label });
      announce(copy.canvas.messages.themeUpdated);
    },
    [announce, applyDoc],
  );

  const insertAtSelection = useCallback(
    (
      build: (
        pageId: string,
        loc: { parentId: string | null; index?: number; slot?: string },
      ) => { ok: true; document: AppDocumentV2; affectedIds: string[] } | { ok: false; reason: string },
      label: string,
    ) => {
      const s = stateRef.current;
      const doc = docRef.current;
      const page = doc.pages.find((p) => p.id === s.editPageId) ?? doc.pages[0];
      if (!page) return;
      if (countNodes(page.nodes) >= MAX_COMPONENTS) {
        announce(copy.canvas.stage.maxNodes);
        return;
      }
      const loc = resolveInsertLocation(page, s.selectedNodeIds);
      const parentNode = loc.parentId ? findNodeById(page.nodes, loc.parentId) : null;
      const slot =
        parentNode?.type === 'tabs' ? parentNode.props.tabs[0]?.id : undefined;
      const res = build(page.id, {
        parentId: loc.parentId,
        ...(loc.index !== undefined ? { index: loc.index } : {}),
        ...(slot ? { slot } : {}),
      });
      if (!res.ok) {
        announce(res.reason);
        return;
      }
      applyDoc(res.document, {
        label,
        selectedNodeIds: res.affectedIds,
        primarySelectedId: res.affectedIds[0] ?? null,
      });
      announce(label);
    },
    [announce, applyDoc],
  );

  const handleInsert = useCallback(
    (type: ComponentType) => {
      insertAtSelection(
        (pageId, loc) =>
          insertComponentAt(docRef.current, {
            type,
            pageId,
            targetParentId: loc.parentId,
            ...(loc.index !== undefined ? { index: loc.index } : {}),
            ...(loc.slot ? { slot: loc.slot } : {}),
          }),
        copy.canvas.messages.inserted,
      );
    },
    [insertAtSelection],
  );

  const handleInsertPreset = useCallback(
    (preset: PresetKey) => {
      insertAtSelection(
        (pageId, loc) =>
          insertPresetAt(docRef.current, preset, {
            pageId,
            targetParentId: loc.parentId,
            ...(loc.index !== undefined ? { index: loc.index } : {}),
          }),
        copy.canvas.messages.inserted,
      );
    },
    [insertAtSelection],
  );

  const handleInsertFieldOnCanvas = useCallback(
    (field: Field, collectionKey: string) => {
      const s = stateRef.current;
      const doc = docRef.current;
      const page = doc.pages.find((p) => p.id === s.editPageId) ?? doc.pages[0];
      if (!page) return;
      if (countNodes(page.nodes) >= MAX_COMPONENTS) {
        announce(copy.canvas.stage.maxNodes);
        return;
      }
      const fieldNode = createFieldNodeFromField(field);
      // 1) If the current page already has a form bound to this collection, append the input inside it.
      let targetFormId: string | null = null;
      const findForm = (nodes: readonly CanvasNode[]): void => {
        for (const node of nodes) {
          if (targetFormId) return;
          if (node.type === 'form' && node.props.collectionKey === collectionKey && !node.locked) {
            targetFormId = node.id;
            return;
          }
          if (node.children.length > 0) findForm(node.children);
        }
      };
      findForm(page.nodes);

      if (targetFormId) {
        const inserted = insertNodesAt(page.nodes, targetFormId, [fieldNode]);
        if (!inserted.ok) {
          announce(
            inserted.reason === 'max_depth'
              ? copy.canvas.stage.maxDepth
              : copy.canvas.stage.invalidDrop,
          );
          return;
        }
        const nextDoc: AppDocumentV2 = {
          ...doc,
          pages: doc.pages.map((p) => (p.id === page.id ? { ...p, nodes: inserted.nodes } : p)),
        };
        applyDoc(nextDoc, {
          label: copy.canvas.messages.inserted,
          selectedNodeIds: [fieldNode.id],
          primarySelectedId: fieldNode.id,
        });
        announce(copy.canvas.messages.inserted);
        return;
      }

      // 2) Otherwise wrap the field in a new form bound to the collection and insert at page root end.
      const formNode = createNode('form', {
        props: { collectionKey },
        children: [fieldNode],
      });
      const inserted = insertNodesAt(page.nodes, null, [formNode]);
      if (!inserted.ok) {
        announce(copy.canvas.stage.invalidDrop);
        return;
      }
      const nextDoc: AppDocumentV2 = {
        ...doc,
        pages: doc.pages.map((p) => (p.id === page.id ? { ...p, nodes: inserted.nodes } : p)),
      };
      applyDoc(nextDoc, {
        label: copy.canvas.messages.inserted,
        selectedNodeIds: [fieldNode.id],
        primarySelectedId: fieldNode.id,
      });
      announce(copy.canvas.messages.inserted);
    },
    [announce, applyDoc],
  );

  const handleDuplicate = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const s = stateRef.current;
      const res = duplicateComponentsCommand(docRef.current, s.editPageId, ids);
      if (res.newIds.length === 0) return;
      applyDoc(res.document, {
        label: copy.canvas.messages.duplicated,
        selectedNodeIds: res.newIds,
        primarySelectedId: res.newIds[0] ?? null,
      });
      announce(copy.canvas.messages.duplicated);
    },
    [announce, applyDoc],
  );

  const handleCopy = useCallback(
    (ids: string[]) => {
      const s = stateRef.current;
      const page = docRef.current.pages.find((p) => p.id === s.editPageId);
      if (!page || ids.length === 0) return;
      const nodes = extractTopSelectedNodes(page.nodes, ids);
      if (nodes.length === 0) return;
      clipboardRef.current = nodes;
      setClipboardCount(nodes.length);
      announce(copy.canvas.messages.copied);
    },
    [announce],
  );

  const handlePaste = useCallback(() => {
    const s = stateRef.current;
    const doc = docRef.current;
    const clipboard = clipboardRef.current;
    if (clipboard.length === 0) {
      announce(copy.canvas.messages.pasted);
      return;
    }
    const page = doc.pages.find((p) => p.id === s.editPageId) ?? doc.pages[0];
    if (!page) return;
    let targetParentId: string | null = null;
    let index: number | undefined;
    const primaryLoc = s.primarySelectedId
      ? findNodeLocation(page.nodes, s.primarySelectedId)
      : null;
    if (primaryLoc) {
      if (isContainerComponentType(primaryLoc.node.type) && !primaryLoc.node.locked) {
        targetParentId = primaryLoc.node.id;
      } else {
        targetParentId = primaryLoc.parent?.id ?? null;
        index = primaryLoc.index + 1;
      }
    }
    if (targetParentId && clipboard.some((node) => subtreeContainsForm(node))) {
      const ancestorForm = findAncestorFormNode(page.nodes, targetParentId);
      if (ancestorForm) {
        const ancestorLoc = findNodeLocation(page.nodes, ancestorForm.id);
        targetParentId = ancestorLoc?.parent?.id ?? null;
        index = ancestorLoc ? ancestorLoc.index + 1 : undefined;
      }
    }
    const res = pasteComponentsCommand(doc, page.id, clipboard, {
      targetParentId,
      ...(index !== undefined ? { index } : {}),
    });
    if (!res.ok) {
      announce(res.reason);
      return;
    }
    applyDoc(res.document, {
      label: copy.canvas.messages.pasted,
      selectedNodeIds: res.affectedIds,
      primarySelectedId: res.affectedIds[0] ?? null,
    });
    announce(copy.canvas.messages.pasted);
  }, [announce, applyDoc]);

  const handleDeleteSelection = useCallback(() => {
    const s = stateRef.current;
    const ids = s.selectedNodeIds;
    if (ids.length === 0) return;
    const doc = docRef.current;
    const page = doc.pages.find((p) => p.id === s.editPageId);
    if (!page) return;
    const beforeCount = countNodes(page.nodes);
    const res = removeComponentsCommand(doc, page.id, ids);
    const afterPage = res.document.pages.find((p) => p.id === page.id);
    const afterCount = afterPage ? countNodes(afterPage.nodes) : beforeCount;
    if (afterCount === beforeCount) {
      if (res.lockedBlocked) announce(copy.canvas.inspector.lockHelp);
      return;
    }
    applyDoc(res.document, {
      label: copy.canvas.messages.deleted,
      selectedNodeIds: [],
      primarySelectedId: null,
    });
    announce(
      interpolate(copy.canvas.stage.liveDeleted, {
        count: beforeCount - afterCount,
      }),
    );
  }, [announce, applyDoc]);

  const handleSelectAll = useCallback(() => {
    const s = stateRef.current;
    const page = docRef.current.pages.find((p) => p.id === s.editPageId);
    if (!page || page.nodes.length === 0) return;
    const ids = page.nodes.map((node) => node.id);
    dispatch({ type: 'setSelection', nodeIds: ids, primaryId: ids[ids.length - 1] ?? null });
  }, []);

  const handlePositionModeChange = useCallback(
    (ids: string[], positioned: boolean) => {
      const s = stateRef.current;
      const doc = docRef.current;
      const page = doc.pages.find((p) => p.id === s.editPageId);
      if (!page || ids.length === 0) return;
      const positions = positioned
        ? measurePositionsForNodes(ids, artboardRef.current, page.nodes, zoomRef.current)
        : undefined;
      const next = setPositionModeCommand(doc, page.id, ids, positioned, positions);
      applyDoc(next, {
        label: positioned ? copy.canvas.stage.makeFree : copy.canvas.stage.makeFlow,
      });
    },
    [applyDoc],
  );

  const handleNudge = useCallback(
    (dx: number, dy: number) => {
      const s = stateRef.current;
      if (s.selectedNodeIds.length === 0) return;
      const page = docRef.current.pages.find((p) => p.id === s.editPageId);
      if (!page) return;
      const anyPositioned = s.selectedNodeIds.some((id) => {
        const loc = findNodeLocation(page.nodes, id);
        return Boolean(loc?.node.frame?.positioned && !loc.node.locked);
      });
      if (!anyPositioned) return;
      const next = nudgeComponentsCommand(
        docRef.current,
        page.id,
        s.selectedNodeIds,
        dx,
        dy,
        s.device === 'phone' ? 'mobile' : s.device === 'tablet' ? 'tablet' : 'desktop',
      );
      applyDoc(next, {
        coalesceKey: `nudge:${s.selectedNodeIds.join('|')}`,
        label: copy.canvas.stage.positionFree,
      });
    },
    [applyDoc],
  );

  // ---------- Page operations ----------
  const handleAddPage = useCallback(() => {
    const result = addPageToDocument(docRef.current);
    applyDoc(result.document, {
      label: copy.canvas.messages.pageAdded,
      editPageId: result.pageId,
      selectedNodeIds: [],
      primarySelectedId: null,
    });
    announce(copy.canvas.messages.pageAdded);
  }, [announce, applyDoc]);

  const handleDuplicatePage = useCallback(
    (pageId: string) => {
      const result = duplicatePageInDocument(docRef.current, pageId);
      if (!result) return;
      applyDoc(result.document, {
        label: copy.canvas.messages.pageDuplicated,
        editPageId: result.pageId,
        selectedNodeIds: [],
        primarySelectedId: null,
      });
      announce(copy.canvas.messages.pageDuplicated);
    },
    [announce, applyDoc],
  );

  const handleReorderPage = useCallback(
    (pageId: string, direction: 'up' | 'down') => {
      const next = reorderPageInDocument(docRef.current, pageId, direction);
      if (next === docRef.current) return;
      applyDoc(next, { label: copy.canvas.messages.moved });
      announce(copy.canvas.messages.moved);
    },
    [announce, applyDoc],
  );

  const handleDeletePage = useCallback(
    (pageId: string) => {
      const doc = docRef.current;
      if (doc.pages.length <= 1) return;
      const next = deletePageFromDocument(doc, pageId);
      if (next === doc) return;
      const currentEdit = stateRef.current.editPageId;
      const nextEditId =
        currentEdit === pageId
          ? (next.pages.find((p) => p.path === '')?.id ?? next.pages[0]?.id ?? '')
          : currentEdit;
      applyDoc(next, {
        label: copy.canvas.messages.pageDeleted,
        editPageId: nextEditId,
        selectedNodeIds: [],
        primarySelectedId: null,
      });
      announce(copy.canvas.messages.pageDeleted);
    },
    [announce, applyDoc],
  );

  // ---------- Panel apply adapters ----------
  const handleLayersApply = useCallback(
    (
      nextDoc: AppDocumentV2,
      options?: { label?: string; selectedNodeIds?: string[]; editPageId?: string },
    ) => {
      applyDoc(nextDoc, {
        ...(options?.label ? { label: options.label } : {}),
        ...(options?.selectedNodeIds
          ? {
              selectedNodeIds: options.selectedNodeIds,
              primarySelectedId: options.selectedNodeIds[0] ?? null,
            }
          : {}),
        ...(options?.editPageId ? { editPageId: options.editPageId } : {}),
      });
    },
    [applyDoc],
  );

  const handleCollectionsApply = useCallback(
    (nextDoc: AppDocumentV2, options?: { label?: string; coalesceKey?: string }) => {
      applyDoc(nextDoc, {
        ...(options?.label ? { label: options.label } : {}),
        ...(options?.coalesceKey ? { coalesceKey: options.coalesceKey } : {}),
      });
    },
    [applyDoc],
  );

  const handleCanvasApply = useCallback(
    (
      nextDoc: AppDocumentV2,
      options?: { label?: string; coalesceKey?: string; skipHistory?: boolean },
    ) => {
      applyDoc(nextDoc, {
        ...(options?.label ? { label: options.label } : {}),
        ...(options?.coalesceKey ? { coalesceKey: options.coalesceKey } : {}),
        ...(options?.skipHistory !== undefined ? { skipHistory: options.skipHistory } : {}),
      });
    },
    [applyDoc],
  );

  const handleBeginTransaction = useCallback((label?: string) => {
    dispatch({ type: 'beginTransaction', ...(label !== undefined ? { label } : {}) });
  }, []);

  const handleEndTransaction = useCallback(() => {
    dispatch({ type: 'endTransaction' });
  }, []);

  const handleInspectorSelectNodes = useCallback((ids: string[]) => {
    dispatch({
      type: 'setSelection',
      nodeIds: ids,
      primaryId: ids[ids.length - 1] ?? null,
    });
  }, []);

  // ---------- Inline text editing ----------
  const handleInlineStart = useCallback((nodeId: string) => {
    const s = stateRef.current;
    const page = docRef.current.pages.find((p) => p.id === s.editPageId);
    if (!page) return;
    const node = findNodeById(page.nodes, nodeId);
    if (
      !node ||
      node.locked ||
      !(
        node.type === 'heading' ||
        node.type === 'text' ||
        node.type === 'link' ||
        node.type === 'button'
      )
    ) {
      return;
    }
    setEditingNodeId(null);
    setEditBeforeInline(docRef.current);
    dispatch({ type: 'snapshotHistory', label: copy.canvas.topbar.shortcutInlineEdit });
    dispatch({ type: 'setSelection', nodeIds: [nodeId], primaryId: nodeId });
    setEditingNodeId(nodeId);
  }, []);

  const handleInlineChange = useCallback(
    (nodeId: string, value: string) => {
      const s = stateRef.current;
      const page = docRef.current.pages.find((p) => p.id === s.editPageId);
      if (!page) return;
      const node = findNodeById(page.nodes, nodeId);
      if (!node) return;
      let patch: Record<string, unknown> | null = null;
      if (node.type === 'heading') patch = { text: value };
      else if (node.type === 'text') patch = { body: value };
      else if (node.type === 'link' || node.type === 'button') patch = { label: value };
      if (!patch) return;
      const next = updateNodePropsCommand(docRef.current, page.id, [nodeId], patch);
      applyDoc(next, { skipHistory: true });
    },
    [applyDoc],
  );

  const handleInlineCommit = useCallback(() => {
    if (!editingNodeId) return;
    setEditingNodeId(null);
    setEditBeforeInline(null);
    const doc = docRef.current;
    const s = stateRef.current;
    const page = doc.pages.find((p) => p.id === s.editPageId);
    if (page) {
      const node = findNodeById(page.nodes, editingNodeId);
      if (node) {
        announce(
          interpolate(copy.canvas.stage.liveInserted, {
            name: copy.canvas.components[node.type],
          }),
        );
      }
    }
  }, [announce, editingNodeId]);

  const handleInlineCancel = useCallback(() => {
    if (!editingNodeId) return;
    if (editBeforeInline) {
      applyDoc(editBeforeInline, { skipHistory: true });
    }
    setEditingNodeId(null);
    setEditBeforeInline(null);
  }, [applyDoc, editBeforeInline, editingNodeId]);

  // ---------- Preview handlers ----------
  const handlePreviewNavigate = useCallback((pageId: string) => {
    setPreviewPageId(pageId);
  }, []);

  const handlePreviewFormSubmit = useCallback(
    (submission: unknown) => {
      if (stateRef.current.mode !== 'preview') return;
      if (typeof submission !== 'object' || submission === null) return;
      const candidate = submission as { collectionKey?: unknown; data?: unknown };
      if (
        typeof candidate.collectionKey !== 'string' ||
        typeof candidate.data !== 'object' ||
        candidate.data === null
      ) {
        return;
      }
      const collectionKey = candidate.collectionKey;
      const data = candidate.data as Record<string, unknown>;
      setPreviewRowsByCollection((prev) => ({
        ...prev,
        [collectionKey]: [
          ...(prev[collectionKey] ?? []),
          { id: `preview-${Date.now()}-${(prev[collectionKey]?.length ?? 0) + 1}`, data },
        ],
      }));
      announce(copy.canvas.topbar.previewBanner);
    },
    [announce],
  );

  // ---------- Stage geometry callbacks ----------
  const handleViewportWidthChange = useCallback((width: number) => {
    setViewportWidth((prev) => (Math.abs(prev - width) > 1 ? width : prev));
  }, []);

  const handleRegisterArtboard = useCallback((el: HTMLElement | null) => {
    artboardRef.current = el;
  }, []);

  const handleWheelZoom = useCallback(
    (deltaY: number) => {
      setZoomMode('manual');
      setManualZoom((prev) => {
        const base = zoomMode === 'fit' ? fitZoom : prev;
        const next = base + (deltaY < 0 ? 0.1 : -0.1);
        return Math.min(2, Math.max(0.25, Math.round(next * 100) / 100));
      });
    },
    [fitZoom, zoomMode],
  );

  // ---------- Drag and drop (palette ↔ artboard ↔ layers) ----------
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const resolveDropForDrag = useCallback(
    (
      clientX: number,
      clientY: number,
      overId: string | null,
      activeData: CanvasDragData,
    ): ResolvedDrop | null => {
      const s = stateRef.current;
      const page = docRef.current.pages.find((p) => p.id === s.editPageId);
      if (!page) return null;
      const inner = artboardRef.current;
      const rect = inner?.getBoundingClientRect();
      const insideArtboard =
        rect !== undefined &&
        clientX >= rect.left - 16 &&
        clientX <= rect.right + 16 &&
        clientY >= rect.top - 40 &&
        clientY <= rect.bottom + 260;
      const movingIds =
        dragStateRef.current?.movingIds ??
        (activeData.source === 'palette' ? [] : [activeData.nodeId]);

      if (inner && insideArtboard) {
        const resolution = resolveDropTargetAtPoint(
          inner,
          clientX,
          clientY,
          page.nodes,
          zoomRef.current,
          movingIds,
        );
        if (resolution) {
          return {
            targetParentId: resolution.targetParentId,
            index: resolution.index,
            ...(resolution.slot !== undefined ? { slot: resolution.slot } : {}),
            indicator: resolution.indicator,
          };
        }
      }

      if (overId && overId.startsWith('layer-drop:')) {
        const targetId = overId.slice('layer-drop:'.length);
        const loc = findNodeLocation(page.nodes, targetId);
        if (
          loc &&
          !movingIds.includes(targetId) &&
          !loc.ancestors.some((ancestor) => movingIds.includes(ancestor.id))
        ) {
          const target = loc.node;
          if (isContainerComponentType(target.type) && !target.locked) {
            const slot =
              target.type === 'tabs' ? (target.props.tabs[0]?.id ?? undefined) : undefined;
            return {
              targetParentId: target.id,
              index: target.children.length,
              ...(slot ? { slot } : {}),
              indicator: null,
            };
          }
          if (!target.locked) {
            const parentId = loc.parent?.id ?? null;
            const slot =
              loc.parent?.type === 'tabs' ? (loc.parent.props.tabs[0]?.id ?? undefined) : undefined;
            return {
              targetParentId: parentId,
              index: loc.index + 1,
              ...(slot ? { slot } : {}),
              indicator: null,
            };
          }
        }
      }
      return null;
    },
    [],
  );

  const updateDragPreview = useCallback(
    (event: DragMoveEvent | DragOverEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const point = pointerPositionFromEvent(event);
      if (!point) return;
      if (
        drag.data.source !== 'palette' &&
        drag.movingIds.length > 0 &&
        draggingPositionedNodes(drag.movingIds, stateRef.current, docRef.current)
      ) {
        // Free-positioned nodes move via x/y; no flow drop line is shown.
        setDropIndicator(null);
        return;
      }
      const overId = 'over' in event && event.over ? String(event.over.id) : null;
      const drop = resolveDropForDrag(point.x, point.y, overId, drag.data);
      setDropIndicator(drop?.indicator ?? null);
    },
    [resolveDropForDrag],
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const raw = event.active.data.current as Partial<CanvasDragData> | undefined;
    if (!raw || (raw.source !== 'palette' && raw.source !== 'canvas' && raw.source !== 'layers')) {
      return;
    }
    const data = raw as CanvasDragData;
    const s = stateRef.current;
    let movingIds: string[] = [];
    if (data.source !== 'palette') {
      movingIds =
        data.source === 'canvas' && s.selectedNodeIds.includes(data.nodeId)
          ? [...s.selectedNodeIds]
          : [data.nodeId];
    }
    dragStateRef.current = {
      data,
      movingIds,
      startPoint: pointerPositionFromEvent({
        activatorEvent: event.activatorEvent,
        delta: { x: 0, y: 0 },
      }),
    };
    setDragLabel(data.label);
    setDropIndicator(null);
    if (data.source !== 'palette' && !s.selectedNodeIds.includes(data.nodeId)) {
      dispatch({ type: 'setSelection', nodeIds: movingIds, primaryId: data.nodeId });
    }
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const drag = dragStateRef.current;
      dragStateRef.current = null;
      setDropIndicator(null);
      setDragLabel(null);
      if (!drag) return;
      const s = stateRef.current;
      if (s.mode !== 'edit') return;
      const point = pointerPositionFromEvent(event);
      const doc = docRef.current;
      const page = doc.pages.find((p) => p.id === s.editPageId) ?? doc.pages[0];
      if (!page) return;

      if (drag.data.source !== 'palette') {
        const ids = drag.movingIds.length > 0 ? drag.movingIds : [drag.data.nodeId];
        const breakpoint = breakpointForDevice(s.device);
        const canMovePositioned =
          point !== null &&
          drag.startPoint !== null &&
          ids.length > 0 &&
          ids.every((id) => {
            const node = findNodeById(page.nodes, id);
            return Boolean(
              node &&
                !node.locked &&
                resolveAppearanceAtBreakpoint(node, breakpoint).frame.positioned,
            );
          });
        if (canMovePositioned && point && drag.startPoint) {
          const zoom = Math.max(0.01, zoomRef.current);
          const nextDoc = movePositionedComponentsCommand(
            doc,
            page.id,
            ids,
            (point.x - drag.startPoint.x) / zoom,
            (point.y - drag.startPoint.y) / zoom,
            { breakpoint, ...(snapEnabled ? { snapSize: 8 } : {}) },
          );
          applyDoc(nextDoc, {
            label: copy.canvas.stage.liveMoved,
            selectedNodeIds: ids,
            primarySelectedId: drag.data.nodeId,
          });
          announce(copy.canvas.stage.liveMoved);
          return;
        }
      }

      const overId = event.over ? String(event.over.id) : null;
      const drop = point
        ? resolveDropForDrag(point.x, point.y, overId, drag.data)
        : null;
      if (!drop) return;

      if (drag.data.source === 'palette') {
        const res = insertComponentAt(doc, {
          type: drag.data.componentType,
          pageId: page.id,
          targetParentId: drop.targetParentId,
          index: drop.index,
          ...(drop.slot !== undefined ? { slot: drop.slot } : {}),
        });
        if (!res.ok) {
          announce(res.reason);
          return;
        }
        applyDoc(res.document, {
          label: copy.canvas.messages.inserted,
          selectedNodeIds: res.affectedIds,
          primarySelectedId: res.affectedIds[0] ?? null,
        });
        announce(copy.canvas.messages.inserted);
        return;
      }

      const ids = drag.movingIds.length > 0 ? drag.movingIds : [drag.data.nodeId];
      const res = moveComponentsCommand(
        doc,
        page.id,
        ids,
        drop.targetParentId,
        drop.index,
        drop.slot,
      );
      if (!res.ok) {
        announce(res.reason);
        return;
      }
      applyDoc(res.document, {
        label: copy.canvas.messages.moved,
        selectedNodeIds: res.affectedIds,
        primarySelectedId: drag.data.nodeId,
      });
      announce(copy.canvas.messages.moved);
    },
    [announce, applyDoc, resolveDropForDrag, snapEnabled],
  );

  const handleDragCancel = useCallback(() => {
    dragStateRef.current = null;
    setDropIndicator(null);
    setDragLabel(null);
  }, []);

  // ---------- Keyboard shortcuts ----------
  const keyboardActionsRef = useRef({
    handleInlineStart,
    handleInlineCancel,
    handleInlineCommit,
    handleCopy,
    handlePaste,
    handleDuplicate,
    handleNudge,
    handleDeleteSelection,
    handleSelectAll,
  });
  useLayoutEffect(() => {
    keyboardActionsRef.current = {
      handleInlineStart,
      handleInlineCancel,
      handleInlineCommit,
      handleCopy,
      handlePaste,
      handleDuplicate,
      handleNudge,
      handleDeleteSelection,
      handleSelectAll,
    };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const keyLower = event.key.toLowerCase();
      const modifier = event.metaKey || event.ctrlKey;

      // Ctrl/Cmd+S works even inside inputs and dialogs.
      if (modifier && keyLower === 's') {
        event.preventDefault();
        void flushSave().then((ok) => {
          if (ok) announce(copy.canvas.topbar.saved);
        });
        return;
      }

      const dialogOpen = Boolean(window.document.querySelector('dialog[open]'));
      if (dialogOpen) return;

      const s = stateRef.current;
      if (s.mode === 'preview') {
        if (event.key === 'Escape') {
          handleTogglePreview();
        }
        return;
      }

      const target = event.target as HTMLElement | null;
      const inField = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );
      if (inField) return;

      const actions = keyboardActionsRef.current;

      if (modifier && keyLower === 'z') {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (modifier && keyLower === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (modifier && keyLower === 'd') {
        if (s.selectedNodeIds.length > 0) {
          event.preventDefault();
          actions.handleDuplicate(s.selectedNodeIds);
        }
        return;
      }
      if (modifier && keyLower === 'c') {
        if (s.selectedNodeIds.length > 0) {
          event.preventDefault();
          actions.handleCopy(s.selectedNodeIds);
        }
        return;
      }
      if (modifier && keyLower === 'v') {
        event.preventDefault();
        actions.handlePaste();
        return;
      }
      if (modifier && keyLower === 'a') {
        event.preventDefault();
        actions.handleSelectAll();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (s.selectedNodeIds.length > 0) {
          event.preventDefault();
          actions.handleDeleteSelection();
        }
        return;
      }
      if (event.key === 'Escape') {
        if (editingNodeId) {
          event.preventDefault();
          actions.handleInlineCancel();
        } else if (s.selectedNodeIds.length > 0) {
          event.preventDefault();
          dispatch({ type: 'setSelection', nodeIds: [] });
        }
        return;
      }
      if (event.key === 'Enter' && !modifier && s.primarySelectedId && !editingNodeId) {
        const page = docRef.current.pages.find((p) => p.id === s.editPageId);
        const node = page ? findNodeById(page.nodes, s.primarySelectedId) : undefined;
        if (
          node &&
          (node.type === 'heading' || node.type === 'text' || node.type === 'link' || node.type === 'button')
        ) {
          event.preventDefault();
          actions.handleInlineStart(node.id);
        }
        return;
      }
      if (
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' ||
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown'
      ) {
        const step = event.shiftKey ? 10 : 1;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        actions.handleNudge(dx, dy);
        return;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [announce, editingNodeId, flushSave, handleRedo, handleTogglePreview, handleUndo]);

  // ---------- Save / conflict / reload / leave ----------
  const handleRetrySave = useCallback(() => {
    void flushSave().then((ok) => {
      if (ok) announce(copy.canvas.topbar.saved);
    });
  }, [announce, flushSave]);

  const loadLatestFromServer = useCallback(async (): Promise<boolean> => {
    const formData = new FormData();
    formData.set('appId', appId);
    try {
      const result = await reloadDraftAction(formData);
      if (!result.ok) {
        announce(
          result.code === 'CONFLICT' ? actionErrorMessage('CONFLICT') : copy.canvas.topbar.reloadFailed,
        );
        return false;
      }
      const parsed = validateDocument(result.data.document);
      if (!parsed.ok) {
        announce(copy.validation.document.invalid);
        return false;
      }
      safelyClearBackup();
      docRef.current = parsed.document;
      nameRef.current = result.data.name;
      revisionRef.current = result.data.draftRevision;
      savedDocRef.current = parsed.document;
      savedNameRef.current = result.data.name;
      dispatch({
        type: 'replaceFromServer',
        document: parsed.document,
        name: result.data.name,
        revision: result.data.draftRevision,
        slug: result.data.slug,
        status: result.data.status,
      });
      setEditingNodeId(null);
      setEditBeforeInline(null);
      setPreviewRowsByCollection({});
      setLocalRecovery(null);
      setConflictDialogOpen(false);
      setLeaveDialogOpen(false);
      setPublishConflict(false);
      setPublishOpen(false);
      setServerIssues([]);
      setPublishError(null);
      setSlugError(null);
      setPublishedResult(null);
      announce(copy.canvas.topbar.loadLatest);
      return true;
    } catch {
      announce(copy.canvas.topbar.reloadFailed);
      return false;
    }
  }, [announce, appId, safelyClearBackup]);

  const handleBackClick = useCallback(
    (event: ReactMouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      void (async () => {
        const s = stateRef.current;
        const dirty =
          docRef.current !== savedDocRef.current ||
          nameRef.current !== savedNameRef.current;
        if (!dirty && s.saveStatus !== 'conflict') {
          router.push('/studio');
          return;
        }
        if (s.saveStatus === 'conflict') {
          setLeaveDialogOpen(true);
          return;
        }
        const ok = await flushSave();
        if (ok) {
          router.push('/studio');
        } else {
          setLeaveDialogOpen(true);
        }
      })();
    },
    [flushSave, router],
  );

  const handleLeaveTrySaveAndExit = useCallback(() => {
    void (async () => {
      const ok = await flushSave();
      if (ok) {
        setLeaveDialogOpen(false);
        router.push('/studio');
      }
    })();
  }, [flushSave, router]);

  const restoreLocalRecovery = useCallback(() => {
    const recovery = localRecovery;
    if (!recovery) return;
    setLocalRecovery(null);
    nameRef.current = recovery.name;
    applyDoc(recovery.document, {
      name: recovery.name,
      label: copy.canvas.messages.restoreLocalDraft,
    });
    announce(copy.canvas.messages.restoreLocalDraft);
  }, [announce, applyDoc, localRecovery]);

  const discardLocalRecovery = useCallback(() => {
    setLocalRecovery(null);
    safelyClearBackup();
    announce(copy.canvas.messages.discardLocalDraft);
  }, [announce, safelyClearBackup]);

  // ---------- Publish flow ----------
  const handlePublishClick = useCallback(() => {
    if (editingNodeId) handleInlineCommit();
    void (async () => {
      const ok = await flushSave();
      setServerIssues([]);
      setPublishError(ok ? null : copy.canvas.publish.saveBeforePublishFailed);
      setPublishConflict(!ok && stateRef.current.saveStatus === 'conflict');
      setSlugError(null);
      setPublishedResult(null);
      setPublishOpen(true);
    })();
  }, [editingNodeId, flushSave, handleInlineCommit]);

  const handlePublishConfirm = useCallback(
    (slugValue: string) => {
      void (async () => {
        setPublishing(true);
        setPublishError(null);
        setSlugError(null);
        setPublishConflict(false);
        try {
          if (editingNodeId) handleInlineCommit();
          const saved = await flushSave();
          if (!saved) {
            setPublishConflict(stateRef.current.saveStatus === 'conflict');
            setPublishError(copy.canvas.publish.saveBeforePublishFailed);
            return;
          }
          const clientValidation = validateForPublish(docRef.current);
          if (!clientValidation.ok) {
            setServerIssues(
              clientValidation.issues.map((issue) => ({
                code: issue.code,
                message: issue.message,
                path: issue.path,
                fieldPath: issue.fieldPath,
                ...(issue.pageId ? { pageId: issue.pageId } : {}),
                ...(issue.nodeId ? { nodeId: issue.nodeId } : {}),
                ...(issue.blockId ? { blockId: issue.blockId } : {}),
              })),
            );
            setPublishError(copy.publish.validationError);
            return;
          }
          const formData = new FormData();
          formData.set('appId', appId);
          formData.set('slug', slugValue);
          formData.set('expectedRevision', String(revisionRef.current));
          const result = await publishAppAction(formData);
          if (result.ok) {
            dispatch({ type: 'publishSucceeded', slug: result.data.slug });
            setPublishedResult(result.data);
            setServerIssues([]);
            setPublishError(null);
            safelyClearBackup();
            router.refresh();
            return;
          }
          if (result.code === 'CONFLICT') {
            setPublishConflict(true);
            setPublishError(actionErrorMessage('CONFLICT'));
            return;
          }
          if (result.code === 'SLUG_TAKEN' || result.fieldErrors?.slug) {
            setSlugError(result.fieldErrors?.slug ?? actionErrorMessage('SLUG_TAKEN'));
            return;
          }
          if (result.code === 'VALIDATION') {
            setServerIssues(readActionIssues(result));
            setPublishError(result.fieldErrors?.document ?? actionErrorMessage('VALIDATION'));
            return;
          }
          setPublishError(actionErrorMessage(result.code));
        } catch {
          setPublishError(actionErrorMessage('INTERNAL'));
        } finally {
          setPublishing(false);
        }
      })();
    },
    [appId, editingNodeId, flushSave, handleInlineCommit, router, safelyClearBackup],
  );

  const handleJumpToIssue = useCallback(
    (issue: ServerIssueItem) => {
      const s = stateRef.current;
      const doc = docRef.current;
      const nodeId = issue.nodeId ?? issue.blockId ?? null;
      const pageId =
        issue.pageId && doc.pages.some((p) => p.id === issue.pageId)
          ? issue.pageId
          : s.editPageId;
      setPublishOpen(false);
      setInspectorTab('content');
      if (pageId !== s.editPageId) dispatch({ type: 'setEditPage', pageId });
      if (
        nodeId &&
        doc.pages.some((p) => p.id === pageId && findNodeById(p.nodes, nodeId))
      ) {
        dispatch({ type: 'setSelection', nodeIds: [nodeId], primaryId: nodeId, pageId });
      }
      if (!isDesktop) {
        setMobileSheet({ side: 'inspector' });
      }
      window.setTimeout(() => {
        const inner = artboardRef.current;
        if (inner && nodeId) {
          const els = inner.querySelectorAll<HTMLElement>('[data-node-id]');
          for (const el of els) {
            if (el.getAttribute('data-node-id') === nodeId) {
              scrollIntoViewSafe(el, reducedMotion);
              break;
            }
          }
        }
        const inspector = window.document.querySelector<HTMLElement>(
          '[data-testid="inspector-panel"]',
        );
        const firstField = inspector?.querySelector<HTMLElement>(
          'input:not([type="color"]):not([readonly]), select, textarea',
        );
        firstField?.focus({ preventScroll: true });
      }, 140);
    },
    [isDesktop, reducedMotion],
  );

  // ---------- Mobile / tablet panels ----------
  const handleOpenPanel = useCallback(
    (kind: 'insert' | 'layers' | 'design' | 'data') => {
      if (kind === 'design') {
        setMobileSheet({ side: 'inspector' });
        return;
      }
      setLeftTab(kind);
      setMobileSheet({ side: 'left', tab: kind });
    },
    [],
  );

  // ---------- Panel builders ----------
  const leftTabs: Array<{ id: LeftTab; label: string; icon: ReactNode }> = [
    { id: 'insert', label: copy.canvas.palette.tabLabel, icon: <Plus size={15} aria-hidden="true" /> },
    { id: 'layers', label: copy.canvas.layers.tabLabel, icon: <Layers size={15} aria-hidden="true" /> },
    { id: 'data', label: copy.canvas.dataPanel.tabLabel, icon: <Database size={15} aria-hidden="true" /> },
  ];

  const paletteNode = (
    <ComponentPalette onInsert={handleInsert} onInsertPreset={handleInsertPreset} />
  );
  const layersNode = (
    <LayersPanel
      document={state.document}
      editPageId={state.editPageId}
      selectedNodeIds={state.selectedNodeIds}
      onApplyDocument={handleLayersApply}
      onSelectNodes={(ids, pageId) =>
        dispatch({
          type: 'setSelection',
          nodeIds: ids,
          ...(pageId ? { pageId } : {}),
        })
      }
      onRevealNode={handleRevealNode}
      onSelectPage={(pageId) => {
        handleSelectPage(pageId);
        setMobileSheet(null);
      }}
      onAddPage={handleAddPage}
      onDuplicatePage={handleDuplicatePage}
      onReorderPage={handleReorderPage}
      onDeletePage={handleDeletePage}
      onAnnounce={announce}
    />
  );
  const dataNode = (
    <CollectionsManager
      document={state.document}
      onApplyDocument={handleCollectionsApply}
      onInsertFieldOnCanvas={handleInsertFieldOnCanvas}
    />
  );
  const renderLeftBody = (tab: LeftTab): ReactNode => {
    if (tab === 'layers') return layersNode;
    if (tab === 'data') return dataNode;
    return paletteNode;
  };

  const inspectorNode = (
    <InspectorPanel
      document={state.document}
      editPageId={state.editPageId}
      selectedNodeIds={state.selectedNodeIds}
      primarySelectedId={state.primarySelectedId}
      device={state.device}
      activeTab={inspectorTab}
      onTabChange={setInspectorTab}
      onApplyDocument={handleCanvasApply}
      onSelectNodes={handleInspectorSelectNodes}
      onRequestPositionMode={handlePositionModeChange}
      onDuplicate={handleDuplicate}
      onAnnounce={announce}
    />
  );

  const showLeftDock = isDesktop && !isPreview && !leftCollapsed;
  const showRightDock = isDesktop && !isPreview && !rightCollapsed;

  const workspaceClass = isDesktop
    ? cx(
        styles.workspace,
        isPreview || (leftCollapsed && rightCollapsed)
          ? styles.workspaceDesktopCenterOnly
          : leftCollapsed
            ? styles.workspaceDesktopNoLeft
            : rightCollapsed
              ? styles.workspaceDesktopNoRight
              : styles.workspaceDesktopAll,
      )
    : cx(styles.workspace, styles.workspaceNarrow);

  const breakpointLabel =
    state.device === 'phone'
      ? copy.canvas.stage.statusBreakpointMobile
      : state.device === 'tablet'
        ? copy.canvas.stage.statusBreakpointTablet
        : copy.canvas.stage.statusBreakpointDesktop;
  const breakpointShort =
    state.device === 'phone'
      ? copy.canvas.topbar.phoneShort
      : state.device === 'tablet'
        ? copy.canvas.topbar.tabletShort
        : copy.canvas.topbar.desktopShort;

  const pageNodeCount = countNodes(pageNodes);

  return (
    <div className={styles.editorRoot} data-testid="editor-canvas">
      <h1 className={styles.srOnly}>{`${copy.canvas.topbar.nameLabel}: ${state.name}`}</h1>
      <div className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <EditorTopbar
        appId={appId}
        name={state.name}
        onNameChange={handleNameChange}
        saveStatus={state.saveStatus}
        saveErrorMessage={state.saveErrorMessage}
        onRetrySave={handleRetrySave}
        canUndo={canUndo(state)}
        canRedo={canRedo(state)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        device={state.device}
        onDeviceChange={handleDeviceChange}
        mode={state.mode}
        onTogglePreview={handleTogglePreview}
        theme={state.document.theme}
        onThemeChange={handleThemeChange}
        onPublishClick={handlePublishClick}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onBackClick={handleBackClick}
        showTabletPanels={false}
        onOpenMobilePanel={handleOpenPanel}
      />

      {state.saveStatus === 'conflict' ? (
        <div className={cx(styles.banner, styles.bannerError)} role="alert">
          <p className={styles.bannerText}>
            <strong>{copy.canvas.topbar.conflictBannerTitle}</strong>{' '}
            {copy.canvas.topbar.conflictBannerBody}
          </p>
          <div className={styles.bannerActions}>
            <Button variant="secondary" onClick={downloadJsonBackup}>
              {copy.canvas.topbar.downloadBackup}
            </Button>
            <Button variant="primary" onClick={() => setConflictDialogOpen(true)}>
              {copy.canvas.topbar.loadLatest}
            </Button>
          </div>
        </div>
      ) : null}

      {state.saveStatus === 'error' && state.saveErrorMessage ? (
        <div className={cx(styles.banner, styles.bannerError)} role="alert">
          <p className={styles.bannerText}>{state.saveErrorMessage}</p>
          <div className={styles.bannerActions}>
            <Button variant="secondary" onClick={handleRetrySave}>
              {copy.canvas.topbar.retry}
            </Button>
          </div>
        </div>
      ) : null}

      {localRecovery ? (
        <div className={cx(styles.banner, styles.bannerWarning)} role="status">
          <p className={styles.bannerText}>
            <strong>{copy.canvas.messages.localDraftTitle}</strong>{' '}
            {copy.canvas.messages.localDraftBody}
          </p>
          <div className={styles.bannerActions}>
            <Button variant="primary" onClick={restoreLocalRecovery}>
              {copy.canvas.messages.restoreLocalDraft}
            </Button>
            <Button variant="secondary" onClick={discardLocalRecovery}>
              {copy.canvas.messages.discardLocalDraft}
            </Button>
          </div>
        </div>
      ) : null}

      {isPreview ? (
        <div className={styles.banner} role="status">
          <p className={styles.bannerText}>{copy.canvas.topbar.previewBanner}</p>
        </div>
      ) : null}

      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragMove={updateDragPreview}
        onDragOver={updateDragPreview}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className={workspaceClass}>
          {showLeftDock ? (
            <aside className={styles.leftDock} aria-label={copy.canvas.topbar.mobilePanelLabel}>
              <div className={styles.dockHeaderBar}>
                <div
                  className={styles.dockTabsInner}
                  role="group"
                  aria-label={copy.canvas.topbar.mobilePanelLabel}
                >
                  {leftTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      className={cx(
                        styles.dockTabBtn,
                        leftTab === tab.id && styles.dockTabBtnActive,
                      )}
                      aria-pressed={leftTab === tab.id}
                      onClick={() => setLeftTab(tab.id)}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={styles.dockCollapseBtn}
                  aria-label={copy.canvas.topbar.collapseLeft}
                  title={copy.canvas.topbar.collapseLeft}
                  onClick={() => setLeftCollapsed(true)}
                >
                  <PanelLeftClose size={16} aria-hidden="true" />
                </button>
              </div>
              <div className={styles.dockBody}>{renderLeftBody(leftTab)}</div>
            </aside>
          ) : null}

          <section className={styles.centerColumn} aria-label={copy.canvas.topbar.mobilePanelLabel}>
            {isDesktop && !isPreview && leftCollapsed ? (
              <button
                type="button"
                className={cx(styles.dockRestoreBtn, styles.dockRestoreLeft)}
                aria-label={copy.canvas.topbar.expandLeft}
                title={copy.canvas.topbar.expandLeft}
                onClick={() => setLeftCollapsed(false)}
              >
                <PanelLeftOpen size={16} aria-hidden="true" />
              </button>
            ) : null}
            {isDesktop && !isPreview && rightCollapsed ? (
              <button
                type="button"
                className={cx(styles.dockRestoreBtn, styles.dockRestoreRight)}
                aria-label={copy.canvas.topbar.expandRight}
                title={copy.canvas.topbar.expandRight}
                onClick={() => setRightCollapsed(false)}
              >
                <PanelRightOpen size={16} aria-hidden="true" />
              </button>
            ) : null}

            <CanvasStage
              document={state.document}
              editPageId={state.editPageId}
              previewPageId={activePreviewPageId}
              mode={state.mode}
              device={state.device}
              zoom={zoom}
              snapEnabled={snapEnabled}
              snapSize={8}
              gridEnabled={gridEnabled}
              rulersEnabled={rulersEnabled && isDesktop}
              selectedNodeIds={state.selectedNodeIds}
              primarySelectedId={state.primarySelectedId}
              editingNodeId={editingNodeId}
              dropIndicator={dropIndicator}
              recordsByNode={recordsByNode}
              countsByCollection={countsByCollection}
              onViewportWidthChange={handleViewportWidthChange}
              onRegisterArtboard={handleRegisterArtboard}
              onSelect={handleSelect}
              onApplyDocument={handleCanvasApply}
              onBeginTransaction={handleBeginTransaction}
              onEndTransaction={handleEndTransaction}
              onInlineStart={handleInlineStart}
              onInlineChange={handleInlineChange}
              onInlineCommit={handleInlineCommit}
              onInlineCancel={handleInlineCancel}
              onPositionModeChange={handlePositionModeChange}
              onDuplicate={handleDuplicate}
              onCopy={handleCopy}
              onPaste={handlePaste}
              onAnnounce={announce}
              onWheelZoom={handleWheelZoom}
              onPreviewNavigate={handlePreviewNavigate}
              onPreviewFormSubmit={handlePreviewFormSubmit}
            />

            {announcement ? (
              <div className={styles.canvasToast} role="status" aria-live="polite">
                {announcement}
              </div>
            ) : null}

            <footer className={styles.statusBar}>
              <div className={styles.statusGroup}>
                <span>{currentPage?.title ?? copy.canvas.layers.title}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {interpolate(copy.canvas.stage.statusNodesLabel, {
                    count: pageNodeCount,
                    max: MAX_COMPONENTS,
                  })}
                </span>
                <span aria-hidden="true">·</span>
                <span>{breakpointLabel}</span>
                {clipboardCount > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {copy.canvas.stage.paste} ({clipboardCount})
                    </span>
                  </>
                ) : null}
              </div>
              <div className={styles.statusGroup}>
                {!isPreview ? (
                  <>
                    <button
                      type="button"
                      className={cx(styles.statusBtn, gridEnabled && styles.statusBtnActive)}
                      aria-pressed={gridEnabled}
                      aria-label={copy.canvas.stage.gridLabel}
                      title={copy.canvas.stage.gridLabel}
                      onClick={() => setGridEnabled((v) => !v)}
                    >
                      {copy.canvas.stage.gridLabel}
                    </button>
                    <button
                      type="button"
                      className={cx(styles.statusBtn, snapEnabled && styles.statusBtnActive)}
                      aria-pressed={snapEnabled}
                      aria-label={copy.canvas.stage.snapLabel}
                      title={copy.canvas.stage.snapLabel}
                      onClick={() => setSnapEnabled((v) => !v)}
                    >
                      {copy.canvas.stage.snapLabel}
                    </button>
                    {isDesktop ? (
                      <button
                        type="button"
                        className={cx(styles.statusBtn, rulersEnabled && styles.statusBtnActive)}
                        aria-pressed={rulersEnabled}
                        aria-label={copy.canvas.stage.rulersLabel}
                        title={copy.canvas.stage.rulersLabel}
                        onClick={() => setRulersEnabled((v) => !v)}
                      >
                        {copy.canvas.stage.rulersLabel}
                      </button>
                    ) : null}
                  </>
                ) : null}
                <button
                  type="button"
                  className={styles.statusBtn}
                  aria-label={copy.canvas.stage.zoomOut}
                  title={copy.canvas.stage.zoomOut}
                  onClick={() => {
                    setZoomMode('manual');
                    setManualZoom(Math.max(0.25, Math.round((zoom - 0.1) * 100) / 100));
                  }}
                >
                  −
                </button>
                <button
                  type="button"
                  className={styles.statusBtn}
                  title={copy.canvas.stage.zoomFit}
                  onClick={() => setZoomMode('fit')}
                >
                  {interpolate(copy.canvas.stage.zoomPercentLabel, {
                    percent: Math.round(zoom * 100),
                  })}
                  {' · '}
                  {copy.canvas.stage.zoomFit}
                </button>
                <button
                  type="button"
                  className={styles.statusBtn}
                  aria-label={copy.canvas.stage.zoomIn}
                  title={copy.canvas.stage.zoomIn}
                  onClick={() => {
                    setZoomMode('manual');
                    setManualZoom(Math.min(2, Math.round((zoom + 0.1) * 100) / 100));
                  }}
                >
                  +
                </button>
                <span className={styles.statusBreakpointHide}>{breakpointShort}</span>
              </div>
            </footer>
          </section>

          {showRightDock ? (
            <aside className={styles.rightDock} aria-label={copy.canvas.topbar.mobileDesign}>
              <div className={styles.dockHeaderBar}>
                <span className={styles.dockHeaderLabel}>{copy.canvas.topbar.mobileDesign}</span>
                <button
                  type="button"
                  className={styles.dockCollapseBtn}
                  aria-label={copy.canvas.topbar.collapseRight}
                  title={copy.canvas.topbar.collapseRight}
                  onClick={() => setRightCollapsed(true)}
                >
                  <PanelRightClose size={16} aria-hidden="true" />
                </button>
              </div>
              <div className={styles.dockBody}>{inspectorNode}</div>
            </aside>
          ) : null}
        </div>

        <DragOverlay dropAnimation={null}>
          {dragLabel ? <div className={styles.dragOverlayChip}>{dragLabel}</div> : null}
        </DragOverlay>
      </DndContext>

      {!isDesktop && !isPreview ? (
        <nav
          className={styles.mobileBottomBar}
          aria-label={copy.canvas.topbar.mobilePanelLabel}
        >
          <button
            type="button"
            className={cx(
              styles.mobileNavBtn,
              mobileSheet?.side === 'left' && mobileSheet.tab === 'insert' && styles.mobileNavBtnActive,
            )}
            aria-label={copy.canvas.topbar.openInsertPanel}
            onClick={() => handleOpenPanel('insert')}
          >
            <Plus size={18} aria-hidden="true" />
            <span>{copy.canvas.topbar.mobileInsert}</span>
          </button>
          <button
            type="button"
            className={cx(
              styles.mobileNavBtn,
              mobileSheet?.side === 'left' && mobileSheet.tab === 'layers' && styles.mobileNavBtnActive,
            )}
            aria-label={copy.canvas.layers.tabLabel}
            onClick={() => handleOpenPanel('layers')}
          >
            <Layers size={18} aria-hidden="true" />
            <span>{copy.canvas.topbar.mobileLayers}</span>
          </button>
          <button
            type="button"
            className={cx(
              styles.mobileNavBtn,
              mobileSheet?.side === 'left' && mobileSheet.tab === 'data' && styles.mobileNavBtnActive,
            )}
            aria-label={copy.canvas.dataPanel.title}
            onClick={() => handleOpenPanel('data')}
          >
            <Database size={18} aria-hidden="true" />
            <span>{copy.canvas.topbar.mobileData}</span>
          </button>
          <button
            type="button"
            className={cx(
              styles.mobileNavBtn,
              mobileSheet?.side === 'inspector' && styles.mobileNavBtnActive,
            )}
            aria-label={copy.canvas.topbar.openInspectorPanel}
            onClick={() => handleOpenPanel('design')}
          >
            <SlidersHorizontal size={18} aria-hidden="true" />
            <span>{copy.canvas.topbar.mobileDesign}</span>
          </button>
        </nav>
      ) : null}

      <Sheet
        open={mobileSheet?.side === 'left'}
        onClose={() => setMobileSheet(null)}
        title={copy.canvas.topbar.mobilePanelLabel}
        side={isTabletUp ? 'left' : 'bottom'}
      >
        <div className={styles.mobileSheetBody}>
          <div className={styles.sheetTabsRow} role="group" aria-label={copy.canvas.topbar.mobilePanelLabel}>
            {leftTabs.map((tab) => {
              const active = mobileSheet?.side === 'left' ? mobileSheet.tab === tab.id : leftTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={cx(styles.sheetTabBtn, active && styles.sheetTabBtnActive)}
                  aria-pressed={active}
                  onClick={() => {
                    setLeftTab(tab.id);
                    setMobileSheet({ side: 'left', tab: tab.id });
                  }}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
          <div className={styles.mobileSheetBodyInner}>
            {mobileSheet?.side === 'left' ? renderLeftBody(mobileSheet.tab) : null}
          </div>
        </div>
      </Sheet>

      <Sheet
        open={mobileSheet?.side === 'inspector'}
        onClose={() => setMobileSheet(null)}
        title={copy.canvas.topbar.mobileDesign}
        side={isTabletUp ? 'right' : 'bottom'}
      >
        <div className={styles.mobileSheetBody}>
          <div className={styles.mobileSheetBodyInner}>
            {mobileSheet?.side === 'inspector' ? inspectorNode : null}
          </div>
        </div>
      </Sheet>

      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <PublishReview
        open={publishOpen}
        onClose={() => {
          if (!publishing) setPublishOpen(false);
        }}
        appId={appId}
        document={state.document}
        name={state.name}
        slug={state.slug}
        publishing={publishing}
        publishError={publishError}
        publishConflict={publishConflict}
        slugError={slugError}
        serverIssues={serverIssues}
        publishedResult={publishedResult}
        onPublish={handlePublishConfirm}
        onReloadLatest={() => {
          void loadLatestFromServer();
        }}
        onJumpToIssue={handleJumpToIssue}
      />

      <Dialog
        open={conflictDialogOpen}
        onClose={() => setConflictDialogOpen(false)}
        title={copy.canvas.topbar.conflictReloadTitle}
        description={copy.canvas.topbar.conflictReloadBody}
        footer={
          <>
            <Button variant="secondary" onClick={downloadJsonBackup}>
              {copy.canvas.topbar.downloadBackup}
            </Button>
            <Button variant="secondary" onClick={() => setConflictDialogOpen(false)}>
              {copy.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                void loadLatestFromServer();
              }}
            >
              {copy.canvas.topbar.confirmLoadLatest}
            </Button>
          </>
        }
      >
        <p className={styles.bannerText}>{copy.canvas.topbar.conflictBannerBody}</p>
      </Dialog>

      <Dialog
        open={leaveDialogOpen}
        onClose={() => setLeaveDialogOpen(false)}
        title={copy.canvas.topbar.leaveDialogTitle}
        description={copy.canvas.topbar.leaveDialogBody}
        footer={
          <>
            <Button variant="secondary" onClick={downloadJsonBackup}>
              {copy.canvas.topbar.downloadBackup}
            </Button>
            <Button variant="secondary" onClick={() => setLeaveDialogOpen(false)}>
              {copy.canvas.topbar.stayInEditor}
            </Button>
            <Button variant="secondary" onClick={handleLeaveTrySaveAndExit}>
              {copy.canvas.topbar.retrySaveNow}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setLeaveDialogOpen(false);
                router.push('/studio');
              }}
            >
              {copy.canvas.topbar.leaveAnyway}
            </Button>
          </>
        }
      >
        <p className={styles.bannerText}>{copy.canvas.topbar.leaveDialogBody}</p>
      </Dialog>
    </div>
  );
}
