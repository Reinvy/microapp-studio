import { describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/modules/apps/factories';
import { addBlock, addPage, updatePage } from '@/modules/apps/editor-ops';
import {
  createEditorState,
  editorReducer,
  HISTORY_LIMIT,
  RETRY_DELAYS_MS,
  type EditorState,
} from '@/modules/apps/editor-state';
import type { AppDocumentV1 } from '@/modules/apps/document';

function makeState(document: AppDocumentV1 = createEmptyDocument()): EditorState {
  return createEditorState({
    appId: 'app-1',
    name: 'Aplikasi Uji',
    document,
    serverRevision: 1,
    slug: null,
    status: 'draft',
  });
}

function retitle(state: EditorState, title: string): EditorState {
  const pageId = state.document.pages[0]?.id ?? '';
  return editorReducer(state, {
    type: 'apply-document',
    document: updatePage(state.document, pageId, { title }),
  });
}

describe('editor history reducer', () => {
  it('records document mutations and caps undo history at 50 entries', () => {
    let state = makeState();
    const snapshots: AppDocumentV1[] = [state.document];
    for (let index = 1; index <= 60; index += 1) {
      state = retitle(state, `Judul ${index}`);
      snapshots.push(state.document);
    }

    expect(HISTORY_LIMIT).toBe(50);
    expect(state.history).toHaveLength(50);
    expect(state.saveStatus).toBe('dirty');

    for (let step = 0; step < 50; step += 1) {
      state = editorReducer(state, { type: 'undo' });
    }
    expect(state.history).toHaveLength(0);
    expect(state.document).toEqual(snapshots[10]);
    expect(state.saveStatus).toBe('dirty');

    const oldest = state.document;
    expect(editorReducer(state, { type: 'undo' })).toBe(state);
    expect(state.document).toEqual(oldest);
  });

  it('clears redo history when a new edit arrives after undo', () => {
    let state = makeState();
    state = retitle(state, 'Satu');
    state = retitle(state, 'Dua');
    state = editorReducer(state, { type: 'undo' });
    expect(state.future).toHaveLength(1);
    state = retitle(state, 'Tiga');
    expect(state.future).toHaveLength(0);
    expect(state.history.map((doc) => doc.pages[0]?.title)).toEqual(['Halaman 1', 'Satu']);
    state = editorReducer(state, { type: 'redo' });
    expect(state.document.pages[0]?.title).toBe('Tiga');
  });

  it('restores saved state on undo back to the saved snapshot and marks redo dirty', () => {
    let state = makeState();
    const saved = state.document;
    state = retitle(state, 'Baru');
    expect(state.saveStatus).toBe('dirty');
    state = editorReducer(state, { type: 'undo' });
    expect(state.document).toEqual(saved);
    expect(state.saveStatus).toBe('saved');
    state = editorReducer(state, { type: 'redo' });
    expect(state.document.pages[0]?.title).toBe('Baru');
    expect(state.saveStatus).toBe('dirty');
  });

  it('clears selection when undo removes the selected block', () => {
    let state = makeState();
    const pageId = state.document.pages[0]?.id ?? '';
    const first = addBlock(state.document, pageId, 'heading');
    expect(first).not.toBeNull();
    if (!first) return;
    state = editorReducer(state, {
      type: 'apply-document',
      document: first.document,
      selection: { pageId, blockId: first.blockId },
    });
    state = editorReducer(state, { type: 'select-block', pageId, blockId: first.blockId });
    expect(state.selection.blockId).toBe(first.blockId);

    state = editorReducer(state, { type: 'undo' });
    expect(state.document.pages[0]?.blocks).toHaveLength(0);
    expect(state.selection).toEqual({ pageId, blockId: null });

    state = editorReducer(state, { type: 'redo' });
    expect(state.document.pages[0]?.blocks).toHaveLength(1);
    expect(state.selection.blockId).toBeNull();
  });

  it('keeps a still-existing block selected across undo of another edit', () => {
    let state = makeState();
    const pageId = state.document.pages[0]?.id ?? '';
    const first = addBlock(state.document, pageId, 'heading');
    if (!first) throw new Error('expected block');
    state = editorReducer(state, {
      type: 'apply-document',
      document: first.document,
      selection: { pageId, blockId: first.blockId },
    });
    const second = addBlock(state.document, pageId, 'text');
    if (!second) throw new Error('expected block');
    state = editorReducer(state, {
      type: 'apply-document',
      document: second.document,
      selection: { pageId, blockId: second.blockId },
    });
    state = editorReducer(state, { type: 'select-block', pageId, blockId: first.blockId });
    state = editorReducer(state, { type: 'undo' });
    expect(state.document.pages[0]?.blocks).toHaveLength(1);
    expect(state.selection).toEqual({ pageId, blockId: first.blockId });
  });

  it('falls back to the first page when undo removes the selected page', () => {
    let state = makeState();
    const firstPageId = state.document.pages[0]?.id ?? '';
    const added = addPage(state.document);
    if (!added) throw new Error('expected page');
    const newPageId = added.pages[1]?.id ?? '';
    state = editorReducer(state, {
      type: 'apply-document',
      document: added,
      selection: { pageId: newPageId, blockId: null },
    });
    state = editorReducer(state, { type: 'select-page', pageId: newPageId });
    state = editorReducer(state, { type: 'undo' });
    expect(state.document.pages).toHaveLength(1);
    expect(state.selection).toEqual({ pageId: firstPageId, blockId: null });
  });

  it('resets history and future when loading a fresh server draft', () => {
    let state = makeState();
    state = retitle(state, 'Satu');
    state = retitle(state, 'Dua');
    state = editorReducer(state, { type: 'undo' });
    expect(state.history.length + state.future.length).toBeGreaterThan(0);

    const fresh = createEmptyDocument();
    state = editorReducer(state, {
      type: 'load-document',
      document: fresh,
      name: 'Muat Ulang',
      serverRevision: 7,
      slug: 'muat-ulang',
      status: 'published',
    });
    expect(state.history).toEqual([]);
    expect(state.future).toEqual([]);
    expect(state.document).toBe(fresh);
    expect(state.savedSnapshot).toBe(fresh);
    expect(state.name).toBe('Muat Ulang');
    expect(state.savedName).toBe('Muat Ulang');
    expect(state.serverRevision).toBe(7);
    expect(state.slug).toBe('muat-ulang');
    expect(state.status).toBe('published');
    expect(state.selection).toEqual({ pageId: fresh.pages[0]?.id, blockId: null });
    expect(state.saveStatus).toBe('saved');
    expect(editorReducer(state, { type: 'undo' })).toBe(state);
  });

  it('clears dirty only when the saved snapshot still equals the current document', () => {
    let state = makeState();
    state = retitle(state, 'Pertama');
    const firstSnapshot = state.document;
    state = editorReducer(state, { type: 'save-start' });
    expect(state.saveStatus).toBe('saving');

    state = retitle(state, 'Kedua');
    state = editorReducer(state, {
      type: 'save-success',
      revision: 2,
      snapshot: firstSnapshot,
    });
    expect(state.serverRevision).toBe(2);
    expect(state.savedSnapshot).toBe(firstSnapshot);
    expect(state.saveStatus).toBe('dirty');

    const secondSnapshot = state.document;
    state = editorReducer(state, { type: 'save-success', revision: 3, snapshot: secondSnapshot });
    expect(state.serverRevision).toBe(3);
    expect(state.saveStatus).toBe('saved');
  });

  it('tracks retry attempts and conflict state transitions', () => {
    let state = makeState();
    state = retitle(state, 'Ubah');
    expect(RETRY_DELAYS_MS).toEqual([1000, 2000, 4000, 8000]);
    state = editorReducer(state, { type: 'save-start' });
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      state = editorReducer(state, { type: 'save-retry', attempt });
      expect(state.saveStatus).toBe('saving');
      expect(state.retryAttempt).toBe(attempt);
    }
    state = editorReducer(state, { type: 'save-final-error' });
    expect(state.saveStatus).toBe('error');
    state = editorReducer(state, { type: 'save-manual-retry' });
    expect(state.saveStatus).toBe('saving');
    expect(state.retryAttempt).toBe(0);

    state = editorReducer(state, { type: 'save-conflict' });
    expect(state.saveStatus).toBe('conflict');
    expect(state.conflict).toBe(true);
    state = editorReducer(state, { type: 'save-start' });
    expect(state.saveStatus).toBe('conflict');

    const fresh = createEmptyDocument();
    state = editorReducer(state, {
      type: 'load-document',
      document: fresh,
      name: 'Aplikasi Uji',
      serverRevision: 4,
      slug: null,
      status: 'draft',
    });
    expect(state.conflict).toBe(false);
    expect(state.saveStatus).toBe('saved');
  });

  it('does not push history for selection, mode, device or name changes', () => {
    let state = makeState();
    const pageId = state.document.pages[0]?.id ?? '';
    state = editorReducer(state, { type: 'select-page', pageId });
    state = editorReducer(state, { type: 'select-block', pageId, blockId: null });
    state = editorReducer(state, { type: 'set-mode', mode: 'preview' });
    state = editorReducer(state, { type: 'set-device', device: 'desktop' });
    state = editorReducer(state, { type: 'set-name', name: 'Nama Baru' });
    expect(state.history).toEqual([]);
    expect(state.future).toEqual([]);
    expect(state.saveStatus).toBe('saved');
    expect(state.mode).toBe('preview');
    expect(state.device).toBe('desktop');
    expect(state.name).toBe('Nama Baru');
    expect(state.savedName).toBe('Aplikasi Uji');

    state = editorReducer(state, { type: 'rename-succeeded', name: 'Nama Baru' });
    expect(state.savedName).toBe('Nama Baru');
  });
});
