import {
  MAX_BLOCKS_PER_PAGE,
  MAX_FIELDS_PER_COLLECTION,
  MAX_PAGES,
} from './document';
import type {
  AppDocumentV1,
  Block,
  BlockType,
  Collection,
  Field,
  FieldType,
  Page,
} from './document';
import {
  createBlock,
  createCollection,
  createField,
  createPage,
  generatePagePath,
} from './factories';

export type Direction = 'up' | 'down';

/**
 * Keeps the page-path invariant after every page operation:
 * index 0 always has an empty path, and displaced former first pages receive a
 * unique path generated from their title. Other reorders keep existing paths.
 */
export function normalizePagePaths(document: AppDocumentV1): AppDocumentV1 {
  if (document.pages.length === 0) return document;
  const first = document.pages[0];
  if (!first) return document;

  const needsFirst = first.path !== '';
  const needsOther = document.pages.some((page, index) => index > 0 && page.path === '');
  if (!needsFirst && !needsOther) return document;

  const working = document.pages.map((page, index) =>
    index === 0 && needsFirst ? { ...page, path: '' } : page,
  );
  const taken = new Set<string>();
  for (let index = 1; index < working.length; index += 1) {
    const page = working[index];
    if (page && page.path !== '') taken.add(page.path);
  }

  let changed = needsFirst;
  const pages = working.map((page, index) => {
    if (index === 0 || page.path !== '') return page;
    const generated = generatePagePath(page.title, [...taken]);
    taken.add(generated);
    changed = true;
    return { ...page, path: generated };
  });

  if (!changed) return document;
  return { ...document, pages };
}

export function addPage(document: AppDocumentV1): AppDocumentV1 | null {
  if (document.pages.length >= MAX_PAGES) return null;
  const page = createPage({ existingPages: document.pages });
  return normalizePagePaths({ ...document, pages: [...document.pages, page] });
}

export function deletePage(document: AppDocumentV1, pageId: string): AppDocumentV1 {
  if (document.pages.length <= 1) return document;
  if (!document.pages.some((page) => page.id === pageId)) return document;
  const pages = document.pages.filter((page) => page.id !== pageId);
  return normalizePagePaths({ ...document, pages });
}

export function movePage(
  document: AppDocumentV1,
  pageId: string,
  direction: Direction,
): AppDocumentV1 {
  const index = document.pages.findIndex((page) => page.id === pageId);
  if (index < 0) return document;
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= document.pages.length) return document;
  const pages = [...document.pages];
  const current = pages[index];
  const neighbour = pages[target];
  if (!current || !neighbour) return document;
  pages[index] = neighbour;
  pages[target] = current;
  return normalizePagePaths({ ...document, pages });
}

export interface PagePatch {
  title?: string;
  path?: string;
  width?: Page['width'];
}

export function updatePage(
  document: AppDocumentV1,
  pageId: string,
  patch: PagePatch,
): AppDocumentV1 {
  const pages = document.pages.map((page) => {
    if (page.id !== pageId) return page;
    const next: Page = { ...page };
    if (patch.title !== undefined) next.title = patch.title;
    if (patch.path !== undefined) next.path = patch.path;
    if (patch.width !== undefined) next.width = patch.width;
    return next;
  });
  return normalizePagePaths({ ...document, pages });
}

export interface AddBlockResult {
  document: AppDocumentV1;
  blockId: string;
}

export function addBlock(
  document: AppDocumentV1,
  pageId: string,
  type: BlockType,
  afterBlockId?: string | null,
): AddBlockResult | null {
  const page = document.pages.find((candidate) => candidate.id === pageId);
  if (!page || page.blocks.length >= MAX_BLOCKS_PER_PAGE) return null;

  const created = createBlock(type, document.collections);
  const blocks = [...page.blocks];
  const afterIndex =
    afterBlockId === undefined || afterBlockId === null
      ? -1
      : blocks.findIndex((block) => block.id === afterBlockId);
  if (afterIndex >= 0) {
    blocks.splice(afterIndex + 1, 0, created.block);
  } else {
    blocks.push(created.block);
  }

  const nextDocument = normalizePagePaths({
    ...document,
    collections: created.collections,
    pages: document.pages.map((candidate) =>
      candidate.id === pageId ? { ...candidate, blocks } : candidate,
    ),
  });
  return { document: nextDocument, blockId: created.block.id };
}

export function deleteBlock(
  document: AppDocumentV1,
  pageId: string,
  blockId: string,
): AppDocumentV1 {
  const page = document.pages.find((candidate) => candidate.id === pageId);
  if (!page || !page.blocks.some((block) => block.id === blockId)) return document;
  const nextDocument = {
    ...document,
    pages: document.pages.map((candidate) =>
      candidate.id === pageId
        ? { ...candidate, blocks: candidate.blocks.filter((block) => block.id !== blockId) }
        : candidate,
    ),
  };
  return normalizePagePaths(nextDocument);
}

export function moveBlock(
  document: AppDocumentV1,
  pageId: string,
  blockId: string,
  direction: Direction,
): AppDocumentV1 {
  const page = document.pages.find((candidate) => candidate.id === pageId);
  if (!page) return document;
  const index = page.blocks.findIndex((block) => block.id === blockId);
  if (index < 0) return document;
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= page.blocks.length) return document;
  const blocks = [...page.blocks];
  const current = blocks[index];
  const neighbour = blocks[target];
  if (!current || !neighbour) return document;
  blocks[index] = neighbour;
  blocks[target] = current;
  return normalizePagePaths({
    ...document,
    pages: document.pages.map((candidate) =>
      candidate.id === pageId ? { ...candidate, blocks } : candidate,
    ),
  });
}

export function updateBlock(
  document: AppDocumentV1,
  pageId: string,
  blockId: string,
  updater: (block: Block) => Block,
): AppDocumentV1 {
  const page = document.pages.find((candidate) => candidate.id === pageId);
  if (!page) return document;
  const index = page.blocks.findIndex((block) => block.id === blockId);
  const current = index >= 0 ? page.blocks[index] : undefined;
  if (!current) return document;
  const updated = updater(current);
  if (updated === current) return document;
  const blocks = [...page.blocks];
  blocks[index] = updated;
  return normalizePagePaths({
    ...document,
    pages: document.pages.map((candidate) =>
      candidate.id === pageId ? { ...candidate, blocks } : candidate,
    ),
  });
}

export function setBlockCollection(
  document: AppDocumentV1,
  pageId: string,
  blockId: string,
  collectionKey: string,
): AppDocumentV1 {
  return updateBlock(document, pageId, blockId, (block) => {
    if (block.type === 'form') {
      return block.collectionKey === collectionKey ? block : { ...block, collectionKey };
    }
    if (block.type === 'records') {
      const collection = document.collections.find((item) => item.key === collectionKey);
      const columns = collection
        ? collection.fields.slice(0, 3).map((field) => field.key)
        : block.columns;
      return { ...block, collectionKey, columns };
    }
    return block;
  });
}

export interface AddCollectionResult {
  document: AppDocumentV1;
  collectionKey: string;
}

export function addCollection(document: AppDocumentV1): AddCollectionResult {
  const collection = createCollection({ existingCollections: document.collections });
  return {
    document: { ...document, collections: [...document.collections, collection] },
    collectionKey: collection.key,
  };
}

export function deleteCollection(document: AppDocumentV1, collectionKey: string): AppDocumentV1 {
  if (!document.collections.some((collection) => collection.key === collectionKey)) {
    return document;
  }
  return {
    ...document,
    collections: document.collections.filter((collection) => collection.key !== collectionKey),
  };
}

export interface CollectionPatch {
  name?: string;
  publicRead?: boolean;
}

export function updateCollection(
  document: AppDocumentV1,
  collectionKey: string,
  patch: CollectionPatch,
): AppDocumentV1 {
  const collections = document.collections.map((collection) => {
    if (collection.key !== collectionKey) return collection;
    const next: Collection = { ...collection };
    if (patch.name !== undefined) next.name = patch.name;
    if (patch.publicRead !== undefined) next.publicRead = patch.publicRead;
    return next;
  });
  return { ...document, collections };
}

export interface AddFieldResult {
  document: AppDocumentV1;
  fieldKey: string;
}

export function addField(
  document: AppDocumentV1,
  collectionKey: string,
): AddFieldResult | null {
  const collection = document.collections.find((item) => item.key === collectionKey);
  if (!collection || collection.fields.length >= MAX_FIELDS_PER_COLLECTION) return null;
  const field = createField('text', { existingFields: collection.fields });
  return {
    document: {
      ...document,
      collections: document.collections.map((item) =>
        item.key === collectionKey ? { ...item, fields: [...item.fields, field] } : item,
      ),
    },
    fieldKey: field.key,
  };
}

export function deleteField(
  document: AppDocumentV1,
  collectionKey: string,
  fieldKey: string,
): AppDocumentV1 {
  const collection = document.collections.find((item) => item.key === collectionKey);
  if (!collection || collection.fields.length <= 1) return document;
  if (!collection.fields.some((field) => field.key === fieldKey)) return document;
  return {
    ...document,
    collections: document.collections.map((item) =>
      item.key === collectionKey
        ? { ...item, fields: item.fields.filter((field) => field.key !== fieldKey) }
        : item,
    ),
  };
}

export function moveField(
  document: AppDocumentV1,
  collectionKey: string,
  fieldKey: string,
  direction: Direction,
): AppDocumentV1 {
  const collection = document.collections.find((item) => item.key === collectionKey);
  if (!collection) return document;
  const index = collection.fields.findIndex((field) => field.key === fieldKey);
  if (index < 0) return document;
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= collection.fields.length) return document;
  const fields = [...collection.fields];
  const current = fields[index];
  const neighbour = fields[target];
  if (!current || !neighbour) return document;
  fields[index] = neighbour;
  fields[target] = current;
  return {
    ...document,
    collections: document.collections.map((item) =>
      item.key === collectionKey ? { ...item, fields } : item,
    ),
  };
}

export function updateField(
  document: AppDocumentV1,
  collectionKey: string,
  fieldKey: string,
  updater: (field: Field) => Field,
): AppDocumentV1 {
  const collection = document.collections.find((item) => item.key === collectionKey);
  const current = collection?.fields.find((field) => field.key === fieldKey);
  if (!collection || !current) return document;
  const updated = updater(current);
  if (updated === current) return document;
  return {
    ...document,
    collections: document.collections.map((item) =>
      item.key === collectionKey
        ? {
            ...item,
            fields: item.fields.map((field) => (field.key === fieldKey ? updated : field)),
          }
        : item,
    ),
  };
}

export function changeFieldType(field: Field, type: FieldType): Field {
  const next: Field = {
    key: field.key,
    label: field.label,
    type,
    required: field.required,
  };
  if (field.help !== undefined) next.help = field.help;
  if (type === 'select') {
    next.options = field.type === 'select' && field.options ? [...field.options] : ['Opsi 1', 'Opsi 2'];
  }
  return next;
}

export function countCollectionReferences(document: AppDocumentV1, collectionKey: string): number {
  let count = 0;
  for (const page of document.pages) {
    for (const block of page.blocks) {
      if (
        (block.type === 'form' || block.type === 'records') &&
        block.collectionKey === collectionKey
      ) {
        count += 1;
      }
    }
  }
  return count;
}

export function countFieldReferences(
  document: AppDocumentV1,
  collectionKey: string,
  fieldKey: string,
): number {
  let count = 0;
  for (const page of document.pages) {
    for (const block of page.blocks) {
      if (
        block.type === 'records' &&
        block.collectionKey === collectionKey &&
        block.columns.includes(fieldKey)
      ) {
        count += 1;
      }
    }
  }
  return count;
}
