import { describe, expect, it } from 'vitest';
import { validateForPublish } from '@/modules/apps/document';
import type { AppDocumentV1, Page } from '@/modules/apps/document';
import {
  createBlock,
  createEmptyDocument,
  createField,
  createPage,
} from '@/modules/apps/factories';
import {
  addBlock,
  addField,
  addPage,
  countCollectionReferences,
  countFieldReferences,
  deleteCollection,
  deleteField,
  deletePage,
  moveBlock,
  moveField,
  movePage,
  normalizePagePaths,
  updateBlock,
  updateCollection,
  updateField,
} from '@/modules/apps/editor-ops';

function documentWithPages(pages: Page[]): AppDocumentV1 {
  return {
    schemaVersion: 1,
    theme: 'lacquer',
    collections: [],
    pages,
  };
}

function titledPage(title: string, path: string): Page {
  return { ...createPage({ existingPages: [{ id: crypto.randomUUID(), path: 'x', title: 'x', width: 'narrow', blocks: [] }] }), title, path };
}

describe('editor page validation and ordering', () => {
  it('keeps first page path empty and preserves other paths on reorder', () => {
    const beranda = titledPage('Beranda', '');
    const tentang = titledPage('Tentang', 'tentang');
    const kontak = titledPage('Kontak', 'kontak');
    const base = documentWithPages([beranda, tentang, kontak]);

    const movedMiddle = movePage(base, kontak.id, 'up');
    expect(movedMiddle.pages.map((page) => page.id)).toEqual([beranda.id, kontak.id, tentang.id]);
    expect(movedMiddle.pages.map((page) => page.path)).toEqual(['', 'kontak', 'tentang']);

    const movedFirst = movePage(base, tentang.id, 'up');
    expect(movedFirst.pages.map((page) => page.id)).toEqual([tentang.id, beranda.id, kontak.id]);
    expect(movedFirst.pages[0]?.path).toBe('');
    expect(movedFirst.pages[1]?.path).toBe('beranda');
    expect(movedFirst.pages[2]?.path).toBe('kontak');
  });

  it('suffixes generated paths when a displaced first page title collides', () => {
    const first = titledPage('Tentang', '');
    const second = titledPage('Halaman Lain', 'lain');
    const third = titledPage('Tentang Lain', 'tentang');
    const base = documentWithPages([first, second, third]);

    const moved = movePage(base, second.id, 'up');
    expect(moved.pages[0]?.id).toBe(second.id);
    expect(moved.pages[0]?.path).toBe('');
    expect(moved.pages[1]?.id).toBe(first.id);
    expect(moved.pages[1]?.path).toBe('tentang-2');
    expect(moved.pages[2]?.path).toBe('tentang');
  });

  it('assigns the empty path to the new first page when deleting the first page', () => {
    const first = titledPage('Beranda', '');
    const second = titledPage('Tentang', 'tentang');
    const third = titledPage('Kontak', 'kontak');
    const base = documentWithPages([first, second, third]);

    const deletedFirst = deletePage(base, first.id);
    expect(deletedFirst.pages.map((page) => page.id)).toEqual([second.id, third.id]);
    expect(deletedFirst.pages.map((page) => page.path)).toEqual(['', 'kontak']);

    const deletedMiddle = deletePage(base, second.id);
    expect(deletedMiddle.pages.map((page) => page.path)).toEqual(['', 'kontak']);

    const single = deletePage(deletedFirst, second.id);
    expect(single.pages.map((page) => page.id)).toEqual([third.id]);
    expect(single.pages[0]?.path).toBe('');
    expect(deletePage(single, third.id)).toBe(single);
  });

  it('is idempotent when the path invariant already holds', () => {
    const document = createEmptyDocument();
    expect(normalizePagePaths(document)).toBe(document);
    const changed = normalizePagePaths({
      ...document,
      pages: [{ ...document.pages[0]!, path: 'beranda' }],
    });
    expect(changed.pages[0]?.path).toBe('');
    expect(normalizePagePaths(changed)).toBe(changed);
  });

  it('enforces the page maximum of 8 and unique generated paths', () => {
    let document = createEmptyDocument();
    for (let index = 0; index < 7; index += 1) {
      const next = addPage(document);
      expect(next).not.toBeNull();
      if (!next) return;
      document = next;
    }
    expect(document.pages).toHaveLength(8);
    expect(addPage(document)).toBeNull();
    const paths = document.pages.map((page) => page.path);
    expect(paths[0]).toBe('');
    expect(new Set(paths).size).toBe(8);
    expect(paths.slice(1).every((path) => path.length > 0)).toBe(true);
  });

  it('does not change paths when only titles or widths change', () => {
    const first = titledPage('Beranda', '');
    const second = titledPage('Tentang', 'tentang');
    const document = documentWithPages([first, second]);
    const updated = {
      ...document,
      pages: document.pages.map((page) =>
        page.id === first.id ? { ...page, path: 'tidak-boleh' } : page,
      ),
    };
    const normalized = normalizePagePaths(updated);
    expect(normalized.pages[0]?.path).toBe('');
  });
});

describe('editor block and collection operations', () => {
  it('inserts new blocks after the selected block and enforces the 40-block limit', () => {
    let document = createEmptyDocument();
    const pageId = document.pages[0]!.id;
    const first = addBlock(document, pageId, 'heading');
    expect(first).not.toBeNull();
    if (!first) return;
    document = first.document;
    const second = addBlock(document, pageId, 'text');
    if (!second) return;
    document = second.document;
    const inserted = addBlock(document, pageId, 'callout', first.blockId);
    expect(inserted).not.toBeNull();
    if (!inserted) return;
    document = inserted.document;
    expect(document.pages[0]?.blocks.map((block) => block.type)).toEqual([
      'heading',
      'callout',
      'text',
    ]);
    expect(inserted.blockId).not.toBe(first.blockId);

    const reordered = moveBlock(document, pageId, inserted.blockId, 'up');
    expect(reordered.pages[0]?.blocks.map((block) => block.type)).toEqual([
      'callout',
      'heading',
      'text',
    ]);
    expect(moveBlock(reordered, pageId, inserted.blockId, 'up')).toBe(reordered);

    let full = createEmptyDocument();
    const fullPageId = full.pages[0]!.id;
    for (let index = 0; index < 40; index += 1) {
      const result = addBlock(full, fullPageId, 'divider');
      expect(result).not.toBeNull();
      if (!result) return;
      full = result.document;
    }
    expect(full.pages[0]?.blocks).toHaveLength(40);
    expect(addBlock(full, fullPageId, 'text')).toBeNull();
  });

  it('creates every block type with schema-valid defaults', () => {
    for (const type of ['heading', 'text', 'callout', 'divider', 'form', 'records', 'link'] as const) {
      const created = createBlock(type, []);
      expect(created.block.type).toBe(type);
      expect(created.collections.length === 0).toBe(type !== 'form' && type !== 'records');
    }
  });

  it('enforces collection field minimum and maximum', () => {
    let document = createEmptyDocument();
    const collection: AppDocumentV1['collections'][number] = {
      key: 'tamu',
      name: 'Tamu',
      publicRead: false,
      fields: [createField('text', { key: 'nama', label: 'Nama' })],
    };
    document = { ...document, collections: [collection] };
    expect(deleteField(document, 'tamu', 'nama')).toBe(document);
    for (let index = 0; index < 11; index += 1) {
      const added = addField(document, 'tamu');
      expect(added).not.toBeNull();
      if (!added) return;
      document = added.document;
    }
    expect(document.collections[0]?.fields).toHaveLength(12);
    expect(addField(document, 'tamu')).toBeNull();
    const firstKey = document.collections[0]?.fields[0]?.key;
    const secondKey = document.collections[0]?.fields[1]?.key;
    if (!firstKey || !secondKey) return;
    const moved = moveField(document, 'tamu', secondKey, 'up');
    expect(moved.collections[0]?.fields[0]?.key).toBe(secondKey);
    expect(moveField(moved, 'tamu', secondKey, 'up')).toBe(moved);
    const deleted = deleteField(document, 'tamu', firstKey);
    expect(deleted.collections[0]?.fields).toHaveLength(11);
  });

  it('reports dangling references and blocks publish validation', () => {
    let document = createEmptyDocument();
    const pageId = document.pages[0]!.id;
    const records = addBlock(document, pageId, 'records');
    expect(records).not.toBeNull();
    if (!records) return;
    document = records.document;
    const collection = document.collections[0];
    expect(collection?.publicRead).toBe(true);
    expect(validateForPublish(document).ok).toBe(true);

    const privateDoc = updateCollection(document, collection!.key, { publicRead: false });
    const notPublic = validateForPublish(privateDoc);
    expect(notPublic.ok).toBe(false);
    if (!notPublic.ok) {
      expect(notPublic.issues.some((issue) => issue.code === 'collection_not_public')).toBe(true);
    }

    const addedField = addField(document, collection!.key);
    if (!addedField) throw new Error('expected field');
    document = addedField.document;
    const firstFieldKey = collection!.fields[0]!.key;
    const removedField = deleteField(document, collection!.key, firstFieldKey);
    expect(removedField.collections[0]?.fields).toHaveLength(1);
    expect(countFieldReferences(removedField, collection!.key, firstFieldKey)).toBe(1);
    const missingColumn = validateForPublish(removedField);
    expect(missingColumn.ok).toBe(false);
    if (!missingColumn.ok) {
      const issue = missingColumn.issues.find((candidate) => candidate.code === 'missing_column');
      expect(issue).toBeDefined();
      expect(issue?.pageId).toBe(pageId);
      expect(issue?.blockId).toBe(records.blockId);
    }

    const form = addBlock(removedField, pageId, 'form');
    if (!form) throw new Error('expected form');
    const withForm = form.document;
    expect(countCollectionReferences(withForm, collection!.key)).toBe(2);
    const missingCollection = deleteCollection(withForm, collection!.key);
    expect(countCollectionReferences(missingCollection, collection!.key)).toBe(2);
    const invalid = validateForPublish(missingCollection);
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(
        invalid.issues.filter((issue) => issue.code === 'missing_collection'),
      ).toHaveLength(2);
      expect(invalid.issues.every((issue) => issue.pageId === pageId)).toBe(true);
    }
  });

  it('reports missing link targets and self-links per page and block', () => {
    let document = createEmptyDocument();
    const pageId = document.pages[0]!.id;
    const link = addBlock(document, pageId, 'link');
    if (!link) throw new Error('expected link');
    document = link.document;

    const selfLinkDoc = updateBlock(document, pageId, link.blockId, (block) =>
      block.type === 'link'
        ? { ...block, target: { type: 'page', pageId } }
        : block,
    );
    const selfCheck = validateForPublish(selfLinkDoc);
    expect(selfCheck.ok).toBe(false);
    if (!selfCheck.ok) {
      expect(selfCheck.issues[0]?.code).toBe('self_link');
      expect(selfCheck.issues[0]?.blockId).toBe(link.blockId);
      expect(selfCheck.issues[0]?.pageId).toBe(pageId);
    }

    const missingTargetDoc = updateBlock(document, pageId, link.blockId, (block) =>
      block.type === 'link'
        ? { ...block, target: { type: 'page', pageId: crypto.randomUUID() } }
        : block,
    );
    const missingCheck = validateForPublish(missingTargetDoc);
    expect(missingCheck.ok).toBe(false);
    if (!missingCheck.ok) {
      expect(missingCheck.issues[0]?.code).toBe('missing_link_target');
    }
  });

  it('edits field labels, required flag, help text and select options', () => {
    let document = createEmptyDocument();
    document = {
      ...document,
      collections: [
        {
          key: 'tamu',
          name: 'Tamu',
          publicRead: false,
          fields: [createField('select', { key: 'hadir', label: 'Hadir', options: ['Ya', 'Tidak'] })],
        },
      ],
    };
    const updated = updateField(document, 'tamu', 'hadir', (field) => ({
      ...field,
      label: 'Kehadiran',
      required: false,
      help: 'Pilih salah satu',
    }));
    const field = updated.collections[0]?.fields[0];
    expect(field?.label).toBe('Kehadiran');
    expect(field?.required).toBe(false);
    expect(field?.help).toBe('Pilih salah satu');
    expect(field?.options).toEqual(['Ya', 'Tidak']);
  });
});
