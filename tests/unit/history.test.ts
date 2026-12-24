import { describe, expect, it } from 'vitest';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { createEmptyDocumentV2, createNode } from '@/modules/canvas/factories';
import { updateNodePropsCommand } from '@/modules/canvas/commands';
import {
  DEFAULT_COALESCE_WINDOW_MS,
  HISTORY_LIMIT,
  MAX_SAVE_RETRIES,
  RETRY_DELAYS_MS,
  canRedo,
  canUndo,
  createEditorState,
  editorReducer,
  isDirty,
  type EditorState,
} from '@/modules/apps/editor-state';

function makeDocument(): AppDocumentV2 {
  const base = createEmptyDocumentV2();
  return { ...base, pages: base.pages.map((p, i) => (i === 0 ? { ...p, path: '' } : p)) };
}

function makeState(document: AppDocumentV2 = makeDocument()): EditorState {
  return createEditorState({
    name: 'Aplikasi Uji',
    document,
    serverRevision: 1,
    slug: null,
    status: 'draft',
  });
}

function firstNodeId(doc: AppDocumentV2): string {
  const section = doc.pages[0]?.nodes[0];
  const heading = section?.children[0];
  if (!heading) throw new Error('expected starter heading');
  return heading.id;
}

function withHeading(state: EditorState, text: string): AppDocumentV2 {
  const pageId = state.editPageId;
  const id = firstNodeId(state.document);
  return updateNodePropsCommand(state.document, pageId, [id], { text });
}

describe('editor V2 history reducer', () => {
  it('coalesces typing bursts with the same key into one undo step and separates bursts by key or window', () => {
    let state = makeState();
    const initial = state.document;
    state = editorReducer(state, {
      type: 'applyDocument',
      document: withHeading(state, 'H'),
      coalesceKey: 'heading-text',
      now: 1_000,
    });
    state = editorReducer(state, {
      type: 'applyDocument',
      document: withHeading(state, 'Ha'),
      coalesceKey: 'heading-text',
      now: 1_200,
    });
    state = editorReducer(state, {
      type: 'applyDocument',
      document: withHeading(state, 'Halo'),
      coalesceKey: 'heading-text',
      now: 1_400,
    });
    expect(state.history).toHaveLength(1);
    expect(state.saveStatus).toBe('dirty');

    state = editorReducer(state, { type: 'undo' });
    expect(state.document).toBe(initial);
    state = editorReducer(state, { type: 'redo' });
    expect(state.history).toHaveLength(1);

    state = editorReducer(state, {
      type: 'applyDocument',
      document: withHeading(state, 'Halo dunia'),
      coalesceKey: 'other-prop',
      now: 1_500,
    });
    expect(state.history).toHaveLength(2);

    state = editorReducer(state, {
      type: 'applyDocument',
      document: withHeading(state, 'Halo dunia lanjut'),
      coalesceKey: 'other-prop',
      now: 1_500 + DEFAULT_COALESCE_WINDOW_MS + 10,
    });
    expect(state.history).toHaveLength(3);
  });

  it('caps discrete history at 100 entries and clears redo stack on new edits', () => {
    let state = makeState();
    expect(HISTORY_LIMIT).toBe(100);
    for (let i = 1; i <= 110; i += 1) {
      state = editorReducer(state, {
        type: 'applyDocument',
        document: withHeading(state, `Judul ${i}`),
      });
    }
    expect(state.history).toHaveLength(100);
    expect(canUndo(state)).toBe(true);

    state = editorReducer(state, { type: 'undo' });
    expect(canRedo(state)).toBe(true);
    state = editorReducer(state, {
      type: 'applyDocument',
      document: withHeading(state, 'Cabang baru'),
    });
    expect(state.future).toHaveLength(0);
    expect(canRedo(state)).toBe(false);
  });

  it('supports gesture transactions with skipHistory updates as a single undo and cancelTransaction rollback', () => {
    let state = makeState();
    const initial = state.document;
    state = editorReducer(state, { type: 'beginTransaction', label: 'Geser' });
    for (let step = 1; step <= 20; step += 1) {
      state = editorReducer(state, {
        type: 'applyDocument',
        document: withHeading(state, `Geser ${step}`),
        skipHistory: true,
      });
    }
    expect(state.history).toHaveLength(1);
    state = editorReducer(state, { type: 'endTransaction' });
    expect(state.activeCoalesceKey).toBeNull();
    state = editorReducer(state, { type: 'undo' });
    expect(state.document).toBe(initial);

    state = editorReducer(state, { type: 'redo' });
    const beforeSecondTx = state.document;
    const historyBeforeSecondTx = state.history.length;
    state = editorReducer(state, { type: 'beginTransaction' });
    state = editorReducer(state, {
      type: 'applyDocument',
      document: withHeading(state, 'Dibatalkan'),
      skipHistory: true,
    });
    state = editorReducer(state, { type: 'cancelTransaction' });
    expect(state.document).toBe(beforeSecondTx);
    expect(state.history).toHaveLength(historyBeforeSecondTx);
  });

  it('restores and filters selection across undo/redo without marking selection-only changes dirty', () => {
    let state = makeState();
    const pageId = state.editPageId;
    const existingId = firstNodeId(state.document);
    const extra = createNode('text');
    const section = state.document.pages[0]!.nodes[0]!;
    const insertedDoc: AppDocumentV2 = {
      ...state.document,
      pages: state.document.pages.map((page) =>
        page.id === pageId
          ? {
              ...page,
              nodes: page.nodes.map((n) =>
                n.id === section.id ? { ...n, children: [...n.children, extra] } : n,
              ),
            }
          : page,
      ),
    };

    state = editorReducer(state, {
      type: 'setSelection',
      nodeIds: [existingId],
      pageId,
    });
    expect(state.saveStatus).toBe('saved');
    expect(isDirty(state)).toBe(false);
    expect(state.history).toHaveLength(0);

    state = editorReducer(state, {
      type: 'applyDocument',
      document: insertedDoc,
      selectedNodeIds: [extra.id],
    });
    expect(state.selectedNodeIds).toEqual([extra.id]);

    state = editorReducer(state, { type: 'undo' });
    expect(state.selectedNodeIds).toEqual([existingId]);

    // A deleted node id is filtered out when an action explicitly supplies stale ids.
    const deletedDoc = state.document;
    void deletedDoc;
    state = editorReducer(state, {
      type: 'setSelection',
      nodeIds: ['missing-node-id', existingId],
      primaryId: 'missing-node-id',
    });
    expect(state.selectedNodeIds).toEqual([existingId]);
    expect(state.primarySelectedId).toBe(existingId);
  });

  it('coalesces app name renames, tracks dirty separately, and saves sent snapshots safely while editing continues', () => {
    let state = makeState();
    state = editorReducer(state, { type: 'rename', name: 'Aplikasi', now: 100 });
    state = editorReducer(state, { type: 'rename', name: 'Aplikasi Kita', now: 200 });
    expect(state.history).toHaveLength(1);
    expect(state.name).toBe('Aplikasi Kita');
    expect(isDirty(state)).toBe(true);

    const sentDoc = state.document;
    const sentName = state.name;
    state = editorReducer(state, { type: 'saveStarted' });
    expect(state.saveStatus).toBe('saving');
    state = editorReducer(state, {
      type: 'applyDocument',
      document: withHeading(state, 'Edit saat menyimpan'),
      coalesceKey: 'late-edit',
    });
    state = editorReducer(state, {
      type: 'saveSucceeded',
      revision: 2,
      document: sentDoc,
      name: sentName,
    });
    expect(state.serverRevision).toBe(2);
    expect(state.savedDocument).toBe(sentDoc);
    expect(state.savedName).toBe(sentName);
    expect(state.saveStatus).toBe('dirty');
    expect(isDirty(state)).toBe(true);

    state = editorReducer(state, { type: 'undo' });
    expect(state.document).toBe(sentDoc);
    expect(state.name).toBe(sentName);
  });

  it('handles save retries, conflict freeze, manual reload reset, and publish status', () => {
    let state = makeState();
    expect(RETRY_DELAYS_MS).toEqual([1000, 2000, 4000, 8000]);
    expect(MAX_SAVE_RETRIES).toBe(4);

    state = editorReducer(state, { type: 'saveStarted' });
    state = editorReducer(state, { type: 'saveFailed', message: 'Jaringan terputus' });
    expect(state.saveStatus).toBe('error');
    expect(state.saveErrorMessage).toBe('Jaringan terputus');

    state = editorReducer(state, { type: 'saveFailed', conflict: true, message: 'Konflik' });
    expect(state.saveStatus).toBe('conflict');
    state = editorReducer(state, { type: 'saveStarted' });
    expect(state.saveStatus).toBe('conflict');

    const fresh = makeDocument();
    state = editorReducer(state, {
      type: 'replaceFromServer',
      document: fresh,
      name: 'Dari Server',
      revision: 9,
      slug: 'dari-server',
      status: 'published',
    });
    expect(state.document).toBe(fresh);
    expect(state.savedDocument).toBe(fresh);
    expect(state.serverRevision).toBe(9);
    expect(state.history).toHaveLength(0);
    expect(state.saveStatus).toBe('saved');

    state = editorReducer(state, { type: 'publishSucceeded', slug: 'slug-baru' });
    expect(state.slug).toBe('slug-baru');
    expect(state.status).toBe('published');
  });

  it('switches pages and devices without pushing undo history or dirtying the document', () => {
    let state = makeState();
    const homeId = state.editPageId;
    const withNewPage: AppDocumentV2 = {
      ...state.document,
      pages: [
        ...state.document.pages,
        { ...state.document.pages[0]!, id: '11111111-1111-4111-8111-111111111111', path: 'tentang', title: 'Tentang', nodes: [] },
      ],
    };
    state = editorReducer(state, { type: 'applyDocument', document: withNewPage });
    state = editorReducer(state, { type: 'undo' });
    expect(state.history).toHaveLength(0);

    state = editorReducer(state, { type: 'applyDocument', document: withNewPage });
    const secondId = '11111111-1111-4111-8111-111111111111';
    state = editorReducer(state, { type: 'setEditPage', pageId: secondId });
    expect(state.editPageId).toBe(secondId);
    expect(state.history).toHaveLength(1);

    state = editorReducer(state, { type: 'setMode', mode: 'preview' });
    state = editorReducer(state, { type: 'setDevice', device: 'phone' });
    expect(state.mode).toBe('preview');
    expect(state.device).toBe('phone');
    expect(homePageHome(state)).toBe(homeId);
  });
});

function homePageHome(state: EditorState): string | undefined {
  return state.document.pages.find((p) => p.path === '')?.id;
}
