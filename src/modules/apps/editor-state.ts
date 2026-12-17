import type { AppDocumentV1 } from './document';

export const HISTORY_LIMIT = 50;
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000] as const;
export const MAX_SAVE_RETRIES = RETRY_DELAYS_MS.length;

export type EditorSaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';
export type EditorMode = 'edit' | 'preview';
export type EditorDevice = 'phone' | 'desktop';

export interface EditorSelection {
  pageId: string;
  blockId: string | null;
}

export interface EditorState {
  appId: string;
  document: AppDocumentV1;
  name: string;
  savedName: string;
  slug: string | null;
  status: 'draft' | 'published';
  serverRevision: number;
  savedSnapshot: AppDocumentV1;
  selection: EditorSelection;
  mode: EditorMode;
  device: EditorDevice;
  history: AppDocumentV1[];
  future: AppDocumentV1[];
  saveStatus: EditorSaveStatus;
  retryAttempt: number;
  conflict: boolean;
}

export interface CreateEditorStateOptions {
  appId: string;
  name: string;
  document: AppDocumentV1;
  serverRevision: number;
  slug: string | null;
  status: 'draft' | 'published';
  mode?: EditorMode;
  device?: EditorDevice;
}

export function resolveSelection(
  document: AppDocumentV1,
  selection: EditorSelection,
): EditorSelection {
  const page = document.pages.find((candidate) => candidate.id === selection.pageId);
  if (!page) {
    const firstPage = document.pages[0];
    return {
      pageId: firstPage?.id ?? selection.pageId,
      blockId: null,
    };
  }
  const blockId =
    selection.blockId !== null &&
    page.blocks.some((block) => block.id === selection.blockId)
      ? selection.blockId
      : null;
  return { pageId: page.id, blockId };
}

export function createEditorState(options: CreateEditorStateOptions): EditorState {
  const firstPageId = options.document.pages[0]?.id ?? '';
  return {
    appId: options.appId,
    document: options.document,
    name: options.name,
    savedName: options.name,
    slug: options.slug,
    status: options.status,
    serverRevision: options.serverRevision,
    savedSnapshot: options.document,
    selection: { pageId: firstPageId, blockId: null },
    mode: options.mode ?? 'edit',
    device: options.device ?? 'phone',
    history: [],
    future: [],
    saveStatus: 'saved',
    retryAttempt: 0,
    conflict: false,
  };
}

export type EditorAction =
  | { type: 'apply-document'; document: AppDocumentV1; selection?: Partial<EditorSelection> }
  | { type: 'select-page'; pageId: string }
  | { type: 'select-block'; pageId: string; blockId: string | null }
  | { type: 'navigate-preview'; pageId: string }
  | { type: 'set-mode'; mode: EditorMode }
  | { type: 'set-device'; device: EditorDevice }
  | { type: 'set-name'; name: string }
  | { type: 'rename-succeeded'; name: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'save-start' }
  | { type: 'save-success'; revision: number; snapshot: AppDocumentV1 }
  | { type: 'save-conflict' }
  | { type: 'save-retry'; attempt: number }
  | { type: 'save-final-error' }
  | { type: 'save-manual-retry' }
  | { type: 'load-document';
      document: AppDocumentV1;
      name: string;
      serverRevision: number;
      slug: string | null;
      status: 'draft' | 'published';
    }
  | { type: 'publish-succeeded'; slug: string };

function statusForDocument(state: EditorState, document: AppDocumentV1): EditorSaveStatus {
  if (state.conflict) return 'conflict';
  return document === state.savedSnapshot ? 'saved' : 'dirty';
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'apply-document': {
      const selection = action.selection
        ? resolveSelection(action.document, { ...state.selection, ...action.selection })
        : resolveSelection(action.document, state.selection);
      if (action.document === state.document) {
        return { ...state, selection };
      }
      return {
        ...state,
        document: action.document,
        selection,
        history: [...state.history, state.document].slice(-HISTORY_LIMIT),
        future: [],
        saveStatus: statusForDocument(state, action.document),
        retryAttempt: 0,
      };
    }

    case 'select-page': {
      return {
        ...state,
        selection: resolveSelection(state.document, { pageId: action.pageId, blockId: null }),
      };
    }

    case 'select-block': {
      return {
        ...state,
        selection: resolveSelection(state.document, {
          pageId: action.pageId,
          blockId: action.blockId,
        }),
      };
    }

    case 'navigate-preview': {
      return {
        ...state,
        selection: resolveSelection(state.document, { pageId: action.pageId, blockId: null }),
      };
    }

    case 'set-mode':
      return { ...state, mode: action.mode };

    case 'set-device':
      return { ...state, device: action.device };

    case 'set-name':
      return { ...state, name: action.name };

    case 'rename-succeeded':
      return { ...state, name: action.name, savedName: action.name };

    case 'undo': {
      const previous = state.history[state.history.length - 1];
      if (!previous) return state;
      const future = [state.document, ...state.future].slice(0, HISTORY_LIMIT);
      return {
        ...state,
        document: previous,
        history: state.history.slice(0, -1),
        future,
        selection: resolveSelection(previous, state.selection),
        saveStatus: statusForDocument(state, previous),
        retryAttempt: 0,
      };
    }

    case 'redo': {
      const next = state.future[0];
      if (!next) return state;
      const history = [...state.history, state.document].slice(-HISTORY_LIMIT);
      return {
        ...state,
        document: next,
        history,
        future: state.future.slice(1),
        selection: resolveSelection(next, state.selection),
        saveStatus: statusForDocument(state, next),
        retryAttempt: 0,
      };
    }

    case 'save-start': {
      if (state.conflict) return state;
      return { ...state, saveStatus: 'saving' };
    }

    case 'save-success': {
      return {
        ...state,
        serverRevision: action.revision,
        savedSnapshot: action.snapshot,
        conflict: false,
        retryAttempt: 0,
        saveStatus: state.document === action.snapshot ? 'saved' : 'dirty',
      };
    }

    case 'save-conflict': {
      return { ...state, saveStatus: 'conflict', conflict: true, retryAttempt: 0 };
    }

    case 'save-retry': {
      return { ...state, saveStatus: 'saving', retryAttempt: action.attempt, conflict: false };
    }

    case 'save-final-error': {
      return { ...state, saveStatus: 'error', conflict: false };
    }

    case 'save-manual-retry': {
      return { ...state, saveStatus: 'saving', retryAttempt: 0, conflict: false };
    }

    case 'publish-succeeded': {
      return { ...state, slug: action.slug, status: 'published' };
    }

    case 'load-document': {
      const firstPage = action.document.pages[0];
      return {
        ...state,
        document: action.document,
        name: action.name,
        savedName: action.name,
        slug: action.slug,
        status: action.status,
        serverRevision: action.serverRevision,
        savedSnapshot: action.document,
        selection: {
          pageId: firstPage?.id ?? state.selection.pageId,
          blockId: null,
        },
        history: [],
        future: [],
        saveStatus: 'saved',
        retryAttempt: 0,
        conflict: false,
      };
    }

    default:
      return state;
  }
}
