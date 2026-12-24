import {
  FIELD_TYPES,
  KEY_PATTERN,
  MAX_BLOCKS_PER_PAGE,
  MAX_FIELDS_PER_COLLECTION,
  MAX_PAGES,
} from './document';
import type {
  AppDocumentV2,
  Block,
  BlockType,
  Collection,
  Field,
  FieldType,
  Page,
} from './document';
import { createEmptyDocumentV2 } from '@/modules/canvas/factories';

export const DEFAULT_APP_NAME = 'Aplikasi baru';
export const DEFAULT_PAGE_TITLE = 'Halaman 1';
export const MIN_FIELDS_PER_COLLECTION = 1;

export { MAX_BLOCKS_PER_PAGE, MAX_FIELDS_PER_COLLECTION, MAX_PAGES };

const FIELD_KEY_BASES: Record<FieldType, string> = {
  text: 'teks',
  longText: 'teks_panjang',
  email: 'email',
  number: 'angka',
  select: 'pilihan',
  date: 'tanggal',
  checkbox: 'centang',
};

const FIELD_LABELS: Record<FieldType, string> = {
  text: 'Teks',
  longText: 'Teks panjang',
  email: 'Email',
  number: 'Angka',
  select: 'Pilihan',
  date: 'Tanggal',
  checkbox: 'Centang',
};

function uniqueKey(base: string, existingKeys: Iterable<string>): string {
  const taken = new Set(existingKeys);
  const safeBase = KEY_PATTERN.test(base) ? base : 'koleksi';
  if (!taken.has(safeBase)) return safeBase;
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${safeBase}_${suffix}`;
    if (KEY_PATTERN.test(candidate) && !taken.has(candidate)) return candidate;
  }
}

export function generatePagePath(title: string, existingPaths: readonly string[]): string {
  const normalized = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = (normalized || 'halaman').slice(0, 40).replace(/-+$/g, '') || 'halaman';
  const taken = new Set(existingPaths);
  if (!taken.has(base)) return base;
  for (let suffix = 2; ; suffix += 1) {
    const suffixText = `-${suffix}`;
    const truncated = base.slice(0, 40 - suffixText.length).replace(/-+$/g, '');
    const candidate = `${truncated || 'halaman'}${suffixText}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export interface CreatePageOptions {
  existingPages?: readonly Page[];
  title?: string;
  width?: Page['width'];
}

export function createPage(options: CreatePageOptions = {}): Page {
  const existingPages = options.existingPages ?? [];
  const title =
    options.title ?? (existingPages.length === 0 ? DEFAULT_PAGE_TITLE : `Halaman ${existingPages.length + 1}`);
  const path =
    existingPages.length === 0
      ? ''
      : generatePagePath(
          title,
          existingPages.map((page) => page.path),
        );
  return {
    id: crypto.randomUUID(),
    path,
    title,
    width: options.width ?? 'narrow',
    blocks: [],
  };
}

export interface CreateFieldOptions {
  existingFields?: readonly Field[];
  key?: string;
  label?: string;
  required?: boolean;
  help?: string;
  options?: readonly string[];
}

export function createField(type: FieldType = 'text', options: CreateFieldOptions = {}): Field {
  const existingFields = options.existingFields ?? [];
  const key =
    options.key ?? uniqueKey(FIELD_KEY_BASES[type], existingFields.map((field) => field.key));
  const field: Field = {
    key,
    label: options.label ?? FIELD_LABELS[type],
    type,
    required: options.required ?? true,
  };
  if (options.help !== undefined) {
    field.help = options.help;
  }
  if (type === 'select') {
    const uniqueOptions = [...new Set(options.options ?? ['Opsi 1', 'Opsi 2'])].slice(0, 20);
    field.options = uniqueOptions.length > 0 ? uniqueOptions : ['Opsi 1'];
  }
  return field;
}

export function createFieldForType(type: string, options: CreateFieldOptions = {}): Field {
  const fieldType = (FIELD_TYPES as readonly string[]).includes(type) ? (type as FieldType) : 'text';
  return createField(fieldType, options);
}

export interface CreateCollectionOptions {
  existingCollections?: readonly Collection[];
  key?: string;
  name?: string;
  publicRead?: boolean;
  fields?: readonly Field[];
}

export function createCollection(options: CreateCollectionOptions = {}): Collection {
  const existingCollections = options.existingCollections ?? [];
  const key =
    options.key ??
    uniqueKey(
      'koleksi',
      existingCollections.map((collection) => collection.key),
    );
  const fields =
    options.fields && options.fields.length > 0
      ? [...options.fields]
      : [createField('text', { key: 'nama', label: 'Nama', required: true })];
  return {
    key,
    name: options.name ?? 'Koleksi baru',
    publicRead: options.publicRead ?? false,
    fields,
  };
}

export interface CreateBlockResult {
  block: Block;
  collections: Collection[];
}

export function createBlock(
  type: BlockType,
  existingCollections: readonly Collection[] = [],
): CreateBlockResult {
  const id = crypto.randomUUID();
  let collections = [...existingCollections];

  if (type === 'heading') {
    return { block: { id, type: 'heading', text: 'Judul bagian', level: 2 }, collections };
  }
  if (type === 'text') {
    return { block: { id, type: 'text', body: 'Tuliskan penjelasan di sini.' }, collections };
  }
  if (type === 'callout') {
    return {
      block: {
        id,
        type: 'callout',
        tone: 'note',
        title: 'Catatan',
        body: 'Tuliskan informasi penting untuk pengunjung.',
      },
      collections,
    };
  }
  if (type === 'divider') {
    return { block: { id, type: 'divider' }, collections };
  }
  if (type === 'link') {
    return {
      block: {
        id,
        type: 'link',
        label: 'Buka tautan',
        target: { type: 'url', url: 'https://example.com' },
      },
      collections,
    };
  }

  if (type === 'form') {
    let collection = collections[0];
    if (!collection) {
      collection = createCollection({
        existingCollections: collections,
        name: 'Formulir',
        publicRead: false,
      });
      collections = [...collections, collection];
    }
    return {
      block: {
        id,
        type: 'form',
        collectionKey: collection.key,
        submitLabel: 'Kirim',
        successTitle: 'Terima kasih',
        successText: 'Kiriman Anda sudah kami terima.',
      },
      collections,
    };
  }

  if (type === 'records') {
    let collection = collections.find((item) => item.publicRead);
    if (!collection) {
      collection = createCollection({
        existingCollections: collections,
        name: 'Data',
        publicRead: true,
      });
      collections = [...collections, collection];
    }
    return {
      block: {
        id,
        type: 'records',
        collectionKey: collection.key,
        columns: collection.fields.slice(0, 3).map((field) => field.key),
        limit: 10,
        emptyText: 'Belum ada data.',
      },
      collections,
    };
  }

  return { block: { id, type: 'divider' }, collections };
}

export function createEmptyDocument(): AppDocumentV2 {
  const document = createEmptyDocumentV2();
  if (document.pages.some((page) => page.path === '')) return document;
  return {
    ...document,
    pages: document.pages.map((page, index) =>
      index === 0 ? { ...page, path: '' } : page,
    ),
  };
}

export interface EmptyAppDraft {
  name: string;
  document: AppDocumentV2;
}

export function createEmptyApp(): EmptyAppDraft {
  return {
    name: DEFAULT_APP_NAME,
    document: createEmptyDocument(),
  };
}

export function createBlankPage(existingPages: readonly Page[]): Page {
  return createPage({ existingPages });
}
