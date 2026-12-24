import { describe, expect, it } from 'vitest';
import { validateDocument, validateForPublish } from '@/modules/apps/document';
import type { AppDocumentV2 } from '@/modules/apps/document';
import {
  addCollectionCommand,
  addFieldToCollectionCommand,
  addPageToDocument,
  addPublicSampleCollectionCommand,
  countIncomingPageLinks,
  deleteCollectionCommand,
  deleteFieldCommand,
  deletePageFromDocument,
  duplicatePageInDocument,
  insertComponentAt,
  reorderPageInDocument,
  updateCollectionCommand,
  updateFieldCommand,
  updateNodePropsCommand,
} from '@/modules/canvas/commands';
import { createEmptyDocumentV2 } from '@/modules/canvas/factories';
import {
  countCollectionReferences,
  countFieldReferences,
  reorderFieldInCollection,
} from '@/components/studio/editor/collection-helpers';
import { walkNodes } from '@/modules/canvas/tree';

function insertOrThrow(
  doc: AppDocumentV2,
  options: Parameters<typeof insertComponentAt>[1],
): { document: AppDocumentV2; affectedIds: string[] } {
  const result = insertComponentAt(doc, options);
  if (!result.ok) throw new Error(result.reason);
  return { document: result.document, affectedIds: result.affectedIds };
}

describe('editor page management (V2)', () => {
  it('adds pages with unique paths and reorders without rewriting public paths', () => {
    let doc = createEmptyDocumentV2();
    const home = doc.pages[0]!;
    const about = addPageToDocument(doc, { title: 'Tentang' });
    doc = about.document;
    const contact = addPageToDocument(doc, { title: 'Kontak' });
    doc = contact.document;
    expect(doc.pages.map((page) => page.path)).toEqual(['', 'tentang', 'kontak']);

    const reordered = reorderPageInDocument(doc, contact.pageId, 'up');
    expect(reordered.pages.map((page) => page.id)).toEqual([home.id, contact.pageId, about.pageId]);
    expect(reordered.pages.map((page) => page.path)).toEqual(['', 'kontak', 'tentang']);
    expect(validateDocument(reordered).ok).toBe(true);

    const movedHome = reorderPageInDocument(reordered, home.id, 'down');
    expect(movedHome.pages[0]?.id).toBe(contact.pageId);
    expect(movedHome.pages[0]?.path).toBe('kontak');
    expect(movedHome.pages.find((page) => page.id === home.id)?.path).toBe('');
    expect(validateDocument(movedHome).ok).toBe(true);
  });

  it('duplicates pages with fresh node ids and never deletes the last page', () => {
    let doc = createEmptyDocumentV2();
    const pageId = doc.pages[0]!.id;
    const withHeading = insertOrThrow(doc, { type: 'heading', pageId });
    doc = withHeading.document;

    const duplicated = duplicatePageInDocument(doc, pageId);
    expect(duplicated).not.toBeNull();
    if (!duplicated) return;
    expect(duplicated.document.pages).toHaveLength(2);
    const originalIds = new Set<string>();
    walkNodes(doc.pages[0]!.nodes, (node) => originalIds.add(node.id));
    const copyPage = duplicated.document.pages.find((page) => page.id === duplicated.pageId)!;
    const copyIds: string[] = [];
    walkNodes(copyPage.nodes, (node) => copyIds.push(node.id));
    expect(copyIds.some((id) => originalIds.has(id))).toBe(false);

    const afterDelete = deletePageFromDocument(duplicated.document, duplicated.pageId);
    expect(afterDelete.pages).toHaveLength(1);
    expect(deletePageFromDocument(afterDelete, pageId)).toBe(afterDelete);
  });

  it('counts incoming page links before deleting a linked page', () => {
    let doc = createEmptyDocumentV2();
    const home = doc.pages[0]!;
    const about = addPageToDocument(doc, { title: 'Tentang' });
    doc = about.document;
    const inserted = insertOrThrow(doc, { type: 'link', pageId: home.id });
    doc = updateNodePropsCommand(inserted.document, home.id, inserted.affectedIds, {
      target: { type: 'page', pageId: about.pageId },
    });
    expect(countIncomingPageLinks(doc, about.pageId)).toBe(1);
    expect(countIncomingPageLinks(doc, home.id)).toBe(0);
  });
});

describe('editor collection and field operations (V2)', () => {
  it('caps collections at 30 and fields at 24, supports reorder, and edits metadata', () => {
    let doc = createEmptyDocumentV2();
    for (let index = 0; index < 30; index += 1) {
      doc = addCollectionCommand(doc).document;
    }
    expect(doc.collections).toHaveLength(30);
    const overflowCollection = addCollectionCommand(doc);
    expect(overflowCollection.document.collections).toHaveLength(30);
    expect(validateDocument(overflowCollection.document).ok).toBe(true);

    let single = createEmptyDocumentV2();
    const added = addCollectionCommand(single);
    single = added.document;
    const key = added.collection.key;
    while ((single.collections[0]?.fields.length ?? 0) < 24) {
      single = addFieldToCollectionCommand(single, key, 'text').document;
    }
    expect(single.collections[0]?.fields).toHaveLength(24);
    const overflowField = addFieldToCollectionCommand(single, key, 'text');
    expect(overflowField.document.collections[0]?.fields).toHaveLength(24);

    const [first, second] = single.collections[0]!.fields;
    const reordered = reorderFieldInCollection(single, key, second!.key, 'up');
    expect(reordered.collections[0]?.fields[0]?.key).toBe(second!.key);
    expect(
      reorderFieldInCollection(reordered, key, second!.key, 'up').collections[0]?.fields[0]?.key,
    ).toBe(second!.key);

    const updated = updateFieldCommand(single, key, first!.key, {
      label: 'Nama Baru',
      required: false,
      help: 'Pilih salah satu',
    });
    const updatedField = updated.collections[0]?.fields.find((field) => field.key === first!.key);
    expect(updatedField?.label).toBe('Nama Baru');
    expect(updatedField?.required).toBe(false);
    expect(updatedField?.help).toBe('Pilih salah satu');

    const deleted = deleteFieldCommand(single, key, first!.key);
    expect(deleted.collections[0]?.fields).toHaveLength(23);
  });

  it('flags broken data bindings and blocks publish until references are fixed', () => {
    let doc = createEmptyDocumentV2();
    const pageId = doc.pages[0]!.id;
    const sample = addPublicSampleCollectionCommand(doc);
    doc = sample.document;
    const collection = sample.collection;
    expect(collection.publicRead).toBe(true);

    const records = insertOrThrow(doc, {
      type: 'records',
      pageId,
      collectionKey: collection.key,
    });
    doc = records.document;
    const recordsId = records.affectedIds[0]!;
    const form = insertOrThrow(doc, { type: 'form', pageId, collectionKey: collection.key });
    doc = form.document;

    expect(countCollectionReferences(doc, collection.key)).toBe(2);
    expect(validateForPublish(doc).ok).toBe(true);

    const privateDoc = updateCollectionCommand(doc, collection.key, { publicRead: false });
    const notPublic = validateForPublish(privateDoc);
    expect(notPublic.ok).toBe(false);
    if (!notPublic.ok) {
      expect(notPublic.issues.some((issue) => issue.code === 'collection_not_public')).toBe(true);
    }

    const firstFieldKey = collection.fields[0]!.key;
    expect(countFieldReferences(doc, collection, firstFieldKey)).toBeGreaterThan(0);
    const withoutField = deleteFieldCommand(doc, collection.key, firstFieldKey);
    const missingColumn = validateForPublish(withoutField);
    expect(missingColumn.ok).toBe(false);
    if (!missingColumn.ok) {
      const columnIssue = missingColumn.issues.find((issue) => issue.code === 'missing_column');
      expect(columnIssue).toBeDefined();
      expect(columnIssue?.nodeId).toBe(recordsId);
      expect(columnIssue?.pageId).toBe(pageId);
    }

    const withoutCollection = deleteCollectionCommand(doc, collection.key);
    expect(countCollectionReferences(withoutCollection, collection.key)).toBe(2);
    const missingCollection = validateForPublish(withoutCollection);
    expect(missingCollection.ok).toBe(false);
    if (!missingCollection.ok) {
      expect(
        missingCollection.issues.filter((issue) => issue.code === 'missing_collection'),
      ).toHaveLength(2);
      expect(missingCollection.issues.every((issue) => issue.pageId === pageId)).toBe(true);
    }
  });

  it('reports missing link targets and self-links per page and node', () => {
    let doc = createEmptyDocumentV2();
    const pageId = doc.pages[0]!.id;
    const inserted = insertOrThrow(doc, { type: 'link', pageId });
    doc = inserted.document;
    const linkId = inserted.affectedIds[0]!;

    const selfDoc = updateNodePropsCommand(doc, pageId, [linkId], {
      target: { type: 'page', pageId },
    });
    const selfCheck = validateForPublish(selfDoc);
    expect(selfCheck.ok).toBe(false);
    if (!selfCheck.ok) {
      expect(selfCheck.issues[0]?.code).toBe('self_link');
      expect(selfCheck.issues[0]?.nodeId).toBe(linkId);
      expect(selfCheck.issues[0]?.pageId).toBe(pageId);
    }

    const missingDoc = updateNodePropsCommand(doc, pageId, [linkId], {
      target: { type: 'page', pageId: crypto.randomUUID() },
    });
    const missingCheck = validateForPublish(missingDoc);
    expect(missingCheck.ok).toBe(false);
    if (!missingCheck.ok) {
      expect(missingCheck.issues[0]?.code).toBe('missing_link_target');
      expect(missingCheck.issues[0]?.nodeId).toBe(linkId);
    }
  });
});
