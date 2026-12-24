import type { AppDocumentV2 } from './document';
import { findNodeById } from '@/modules/canvas/tree';

export const HISTORY_LIMIT = 100;
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000] as const;
export const MAX_SAVE_RETRIES = RETRY_DELAYS_MS.length;
export const DEFAULT_COALESCE_WINDOW_MS = 700;
const TRANSACTION_KEY = '__editor_transaction__';

export type EditorSaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';
export type EditorMode = 'edit' | 'preview';
export type EditorDevice = 'phone' | 'tablet' | 'desktop';

export interface HistoryEntry {
  document: AppDocumentV2;
  name: string;
  selectedNodeIds: string[];
  editPageId: string;
  label?: string;
  coalesceKey?: string | null;
  timestamp: number;
}

export interface EditorState {
  document: AppDocumentV2;
  name: string;
  savedDocument: AppDocumentV2;
  savedName: string;
  serverRevision: number;
  slug: string | null;
  status: 'draft' | 'published';
  history: HistoryEntry[];
  future: HistoryEntry[];
  activeCoalesceKey: string | null;
  selectedNodeIds: string[];
  primarySelectedId: string | null;
  editPageId: string;
  mode: EditorMode;
  device: EditorDevice;
  saveStatus: EditorSaveStatus;
  saveErrorMessage: string | null;
  retryAttempt: number;
}

export interface CreateEditorStateOptions {
  name: string;
  document: AppDocumentV2;
  serverRevision: number;
  slug: string | null;
  status: 'draft' | 'published';
  mode?: EditorMode;
  device?: EditorDevice;
}

function homePageId(document: AppDocumentV2, fallback?: string): string {
  if (fallback && document.pages.some((page) => page.id === fallback)) return fallback;
  return (
    document.pages.find((page) => page.path === '')?.id ??
    document.pages[0]?.id ??
    ''
  );
}

function sanitizeSelection(
  document: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  primaryId?: string | null,
): { selectedNodeIds: string[]; primarySelectedId: string | null } {
  const page = document.pages.find((candidate) => candidate.id === pageId);
  if (!page) return { selectedNodeIds: [], primarySelectedId: null };
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    if (findNodeById(page.nodes, id)) {
      seen.add(id);
      unique.push(id);
    }
  }
  const primary =
    primaryId && unique.includes(primaryId)
      ? primaryId
      : (unique[unique.length - 1] ?? null);
  return { selectedNodeIds: unique, primarySelectedId: primary };
}

export function createEditorState(options: CreateEditorStateOptions): EditorState {
  const editPageId = homePageId(options.document);
  return {
    document: options.document,
    name: options.name,
    savedDocument: options.document,
    savedName: options.name,
    serverRevision: options.serverRevision,
    slug: options.slug,
    status: options.status,
    history: [],
    future: [],
    activeCoalesceKey: null,
    selectedNodeIds: [],
    primarySelectedId: null,
    editPageId,
    mode: options.mode ?? 'edit',
    device: options.device ?? 'desktop',
    saveStatus: 'saved',
    saveErrorMessage: null,
    retryAttempt: 0,
  };
}

export type EditorAction =
  | {
      type: 'applyDocument';
      document: AppDocumentV2;
      name?: string;
      label?: string;
      coalesceKey?: string;
      coalesceWindowMs?: number;
      skipHistory?: boolean;
      selectedNodeIds?: string[];
      primarySelectedId?: string | null;
      editPageId?: string;
      now?: number;
    }
  | { type: 'beginTransaction'; label?: string; now?: number }
  | { type: 'snapshotHistory'; label?: string; now?: number }
  | { type: 'endTransaction' }
  | { type: 'cancelTransaction' }
  | { type: 'rename'; name: string; coalesceWindowMs?: number; now?: number }
  | { type: 'setSelection'; nodeIds: readonly string[]; primaryId?: string | null; pageId?: string }
  | { type: 'setEditPage'; pageId: string }
  | { type: 'setMode'; mode: EditorMode }
  | { type: 'setDevice'; device: EditorDevice }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'saveStarted' }
  | {
      type: 'saveSucceeded';
      revision: number;
      document: AppDocumentV2;
      name: string;
    }
  | { type: 'saveFailed'; message?: string | null; conflict?: boolean }
  | { type: 'saveRetryScheduled'; message?: string | null }
  | { type: 'replaceFromServer'; document: AppDocumentV2; name: string; revision: number; slug?: string | null; status?: 'draft' | 'published' }
  | { type: 'publishSucceeded'; slug: string };

export function isDirty(state: EditorState): boolean {
  return state.document !== state.savedDocument || state.name !== state.savedName;
}

export function canUndo(state: EditorState): boolean {
  return state.history.length > 0;
}

export function canRedo(state: EditorState): boolean {
  return state.future.length > 0;
}

function statusAfterDocumentChange(
  state: EditorState,
  document: AppDocumentV2,
  name: string,
): EditorSaveStatus {
  if (state.saveStatus === 'conflict') return 'conflict';
  return document !== state.savedDocument || name !== state.savedName ? 'dirty' : 'saved';
}

function snapshotOf(
  state: EditorState,
  extra: { label?: string; coalesceKey?: string | null; timestamp?: number } = {},
): HistoryEntry {
  return {
    document: state.document,
    name: state.name,
    selectedNodeIds: [...state.selectedNodeIds],
    editPageId: state.editPageId,
    ...(extra.label !== undefined ? { label: extra.label } : {}),
    ...(extra.coalesceKey !== undefined ? { coalesceKey: extra.coalesceKey } : {}),
    timestamp: extra.timestamp ?? Date.now(),
  };
}

function restoreEntry(
  state: EditorState,
  entry: HistoryEntry,
  oppositeStack: HistoryEntry[],
): EditorState {
  const nextEditPageId = homePageId(entry.document, entry.editPageId);
  const sel = sanitizeSelection(entry.document, nextEditPageId, entry.selectedNodeIds);
  return {
    ...state,
    document: entry.document,
    name: entry.name,
    editPageId: nextEditPageId,
    selectedNodeIds: sel.selectedNodeIds,
    primarySelectedId: sel.primarySelectedId,
    future: oppositeStack,
    activeCoalesceKey: null,
    saveStatus: statusAfterDocumentChange(state, entry.document, entry.name),
    saveErrorMessage: null,
  };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'applyDocument': {
      const nextDocument = action.document;
      const nextName = action.name !== undefined ? action.name : state.name;
      const editPageId = homePageId(nextDocument, action.editPageId ?? state.editPageId);
      const sel =
        action.selectedNodeIds !== undefined || action.primarySelectedId !== undefined
          ? sanitizeSelection(
              nextDocument,
              editPageId,
              action.selectedNodeIds ?? state.selectedNodeIds,
              action.primarySelectedId,
            )
          : sanitizeSelection(nextDocument, editPageId, state.selectedNodeIds, state.primarySelectedId);

      const docChanged = nextDocument !== state.document;
      const nameChanged = nextName !== state.name;
      if (!docChanged && !nameChanged) {
        const selectionChanged =
          sel.selectedNodeIds.join('|') !== state.selectedNodeIds.join('|') ||
          sel.primarySelectedId !== state.primarySelectedId ||
          editPageId !== state.editPageId;
        if (!selectionChanged) return state;
        return {
          ...state,
          editPageId,
          selectedNodeIds: sel.selectedNodeIds,
          primarySelectedId: sel.primarySelectedId,
        };
      }

      const now = action.now ?? Date.now();
      const windowMs = action.coalesceWindowMs ?? DEFAULT_COALESCE_WINDOW_MS;
      const top = state.history[state.history.length - 1];
      const coalesceBurst =
        !action.skipHistory &&
        !state.activeCoalesceKey &&
        Boolean(action.coalesceKey) &&
        top !== undefined &&
        top.coalesceKey === action.coalesceKey &&
        now - top.timestamp <= windowMs;

      let history = state.history;
      if (!action.skipHistory && !state.activeCoalesceKey && !coalesceBurst) {
        history = [
          ...state.history,
          snapshotOf(state, {
            ...(action.label !== undefined ? { label: action.label } : {}),
            coalesceKey: action.coalesceKey ?? null,
            timestamp: now,
          }),
        ].slice(-HISTORY_LIMIT);
      }

      return {
        ...state,
        document: nextDocument,
        name: nextName,
        editPageId,
        selectedNodeIds: sel.selectedNodeIds,
        primarySelectedId: sel.primarySelectedId,
        history,
        future: [],
        saveStatus: statusAfterDocumentChange(state, nextDocument, nextName),
        saveErrorMessage: null,
        retryAttempt: 0,
      };
    }

    case 'rename': {
      return editorReducer(state, {
        type: 'applyDocument',
        document: state.document,
        name: action.name,
        coalesceKey: 'app-name',
        ...(action.coalesceWindowMs !== undefined
          ? { coalesceWindowMs: action.coalesceWindowMs }
          : {}),
        ...(action.now !== undefined ? { now: action.now } : {}),
      });
    }

    case 'beginTransaction':
    case 'snapshotHistory': {
      if (state.activeCoalesceKey) return state;
      return {
        ...state,
        history: [
          ...state.history,
          snapshotOf(state, {
            ...(action.label !== undefined ? { label: action.label } : {}),
            coalesceKey: null,
            timestamp: action.now ?? Date.now(),
          }),
        ].slice(-HISTORY_LIMIT),
        future: [],
        activeCoalesceKey: action.type === 'beginTransaction' ? TRANSACTION_KEY : null,
      };
    }

    case 'endTransaction': {
      if (!state.activeCoalesceKey) return state;
      return { ...state, activeCoalesceKey: null };
    }

    case 'cancelTransaction': {
      if (!state.activeCoalesceKey) return state;
      const previous = state.history[state.history.length - 1];
      if (!previous) return { ...state, activeCoalesceKey: null };
      const restored = restoreEntry(state, previous, state.future);
      return {
        ...restored,
        history: state.history.slice(0, -1),
      };
    }

    case 'setSelection': {
      const pageId = homePageId(state.document, action.pageId ?? state.editPageId);
      const sel = sanitizeSelection(
        state.document,
        pageId,
        action.nodeIds,
        action.primaryId !== undefined ? action.primaryId : undefined,
      );
      const sameIds =
        sel.selectedNodeIds.join('|') === state.selectedNodeIds.join('|') &&
        sel.primarySelectedId === state.primarySelectedId &&
        pageId === state.editPageId;
      if (sameIds && !state.activeCoalesceKey) return state;
      return {
        ...state,
        editPageId: pageId,
        selectedNodeIds: sel.selectedNodeIds,
        primarySelectedId: sel.primarySelectedId,
        activeCoalesceKey: null,
      };
    }

    case 'setEditPage': {
      if (action.pageId === state.editPageId) return state;
      if (!state.document.pages.some((page) => page.id === action.pageId)) return state;
      return {
        ...state,
        editPageId: action.pageId,
        selectedNodeIds: [],
        primarySelectedId: null,
        activeCoalesceKey: null,
      };
    }

    case 'setMode': {
      if (state.mode === action.mode) return state;
      return { ...state, mode: action.mode, activeCoalesceKey: null };
    }

    case 'setDevice': {
      if (state.device === action.device) return state;
      return { ...state, device: action.device };
    }

    case 'undo': {
      if (state.activeCoalesceKey) {
        return editorReducer(state, { type: 'cancelTransaction' });
      }
      const previous = state.history[state.history.length - 1];
      if (!previous) return state;
      const currentSnapshot = snapshotOf(state, {
        ...(previous.label !== undefined ? { label: previous.label } : {}),
        coalesceKey: null,
        timestamp: previous.timestamp,
      });
      const future = [currentSnapshot, ...state.future].slice(0, HISTORY_LIMIT);
      return {
        ...restoreEntry(state, previous, future),
        history: state.history.slice(0, -1),
      };
    }

    case 'redo': {
      const next = state.future[0];
      if (!next) return state;
      const currentSnapshot = snapshotOf(state, {
        ...(next.label !== undefined ? { label: next.label } : {}),
        coalesceKey: null,
        timestamp: next.timestamp,
      });
      const history = [...state.history, currentSnapshot].slice(-HISTORY_LIMIT);
      return {
        ...restoreEntry(state, next, state.future.slice(1)),
        history,
      };
    }

    case 'saveStarted': {
      if (state.saveStatus === 'conflict') return state;
      return { ...state, saveStatus: 'saving', saveErrorMessage: null };
    }

    case 'saveSucceeded': {
      const stillDirty =
        state.document !== action.document || state.name !== action.name;
      return {
        ...state,
        savedDocument: action.document,
        savedName: action.name,
        serverRevision: action.revision,
        saveStatus: state.saveStatus === 'conflict' ? 'conflict' : stillDirty ? 'dirty' : 'saved',
        saveErrorMessage: state.saveStatus === 'conflict' ? state.saveErrorMessage : null,
        retryAttempt: 0,
      };
    }

    case 'saveFailed': {
      const conflict = Boolean(action.conflict);
      return {
        ...state,
        saveStatus: conflict ? 'conflict' : 'error',
        saveErrorMessage: action.message ?? state.saveErrorMessage,
        retryAttempt: conflict ? 0 : state.retryAttempt,
      };
    }

    case 'saveRetryScheduled': {
      if (state.saveStatus === 'conflict') return state;
      return {
        ...state,
        saveStatus: 'dirty',
        saveErrorMessage: action.message ?? state.saveErrorMessage,
        retryAttempt: state.retryAttempt + 1,
      };
    }

    case 'replaceFromServer': {
      const editPageId = homePageId(action.document);
      return {
        ...state,
        document: action.document,
        name: action.name,
        savedDocument: action.document,
        savedName: action.name,
        serverRevision: action.revision,
        slug: action.slug !== undefined ? action.slug : state.slug,
        status: action.status !== undefined ? action.status : state.status,
        history: [],
        future: [],
        activeCoalesceKey: null,
        selectedNodeIds: [],
        primarySelectedId: null,
        editPageId,
        mode: 'edit',
        saveStatus: 'saved',
        saveErrorMessage: null,
        retryAttempt: 0,
      };
    }

    case 'publishSucceeded': {
      return { ...state, slug: action.slug, status: 'published' };
    }

    default:
      return state;
  }
}
