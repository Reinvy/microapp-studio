import { describe, expect, it } from 'vitest';
import { copy } from '@/lib/copy';
import {
  MAX_DOCUMENT_BYTES,
  validateDocument,
  validateForPublish,
} from '@/modules/apps/document';
import type { AppDocumentV1, Block } from '@/modules/apps/document';
import {
  createBlock,
  createCollection,
  createEmptyDocument,
  createField,
  createPage,
} from '@/modules/apps/factories';

const PAGE_ID = '22222222-2222-4222-8222-222222222221';
const PAGE_ID_2 = '22222222-2222-4222-8222-222222222222';
const BLOCK_ID = '33333333-3333-4333-8333-333333333331';

function validDocument(): AppDocumentV1 {
  return {
    schemaVersion: 1,
    theme: 'lacquer',
    collections: [],
    pages: [
      {
        id: PAGE_ID,
        path: '',
        title: 'Halaman',
        width: 'narrow',
        blocks: [],
      },
    ],
  };
}

function withBlock(block: unknown): unknown {
  return {
    ...validDocument(),
    pages: [{ ...validDocument().pages[0], blocks: [block] }],
  };
}

function withFields(fields: unknown[]): unknown {
  return {
    ...validDocument(),
    collections: [{ key: 'koleksi', name: 'Koleksi', publicRead: false, fields }],
  };
}

function validField(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { key: 'nama', label: 'Nama', type: 'text', required: true, ...overrides };
}

function validBlock(type: string): Record<string, unknown> {
  const base = { id: BLOCK_ID, type };
  switch (type) {
    case 'heading':
      return { ...base, text: 'Judul', level: 2 };
    case 'text':
      return { ...base, body: 'Isi teks' };
    case 'callout':
      return { ...base, tone: 'note', body: 'Isi catatan' };
    case 'divider':
      return base;
    case 'form':
      return {
        ...base,
        collectionKey: 'koleksi',
        submitLabel: 'Kirim',
        successTitle: 'Terima kasih',
        successText: 'Sudah diterima.',
      };
    case 'records':
      return {
        ...base,
        collectionKey: 'koleksi',
        columns: ['nama'],
        limit: 10,
        emptyText: 'Belum ada data.',
      };
    case 'link':
      return { ...base, label: 'Buka', target: { type: 'url', url: 'https://example.com' } };
    default:
      return base;
  }
}

function indexedPage(index: number): AppDocumentV1['pages'][number] {
  return {
    id: `22222222-2222-4222-8222-${String(index).padStart(12, '0')}`,
    path: index === 0 ? '' : `halaman-${index}`,
    title: `Halaman ${index}`,
    width: 'narrow',
    blocks: [],
  };
}

describe('validateDocument structural rules', () => {
  it('accepts an empty valid document and all seven block types', () => {
    expect(validateDocument(validDocument()).ok).toBe(true);
    const doc = {
      ...validDocument(),
      collections: [
        { key: 'koleksi', name: 'Koleksi', publicRead: true, fields: [validField()] },
      ],
      pages: [
        {
          ...validDocument().pages[0],
          blocks: [
            validBlock('heading'),
            { ...validBlock('text'), id: '33333333-3333-4333-8333-333333333332' },
            { ...validBlock('callout'), id: '33333333-3333-4333-8333-333333333333' },
            { ...validBlock('divider'), id: '33333333-3333-4333-8333-333333333334' },
            { ...validBlock('form'), id: '33333333-3333-4333-8333-333333333335' },
            { ...validBlock('records'), id: '33333333-3333-4333-8333-333333333336' },
            { ...validBlock('link'), id: '33333333-3333-4333-8333-333333333337' },
          ],
        },
      ],
    };
    expect(validateDocument(doc).ok).toBe(true);
  });

  it('rejects unknown properties at every strict object level', () => {
    expect(validateDocument({ ...validDocument(), extra: true }).ok).toBe(false);
    expect(validateDocument(withBlock({ ...validBlock('text'), extra: true })).ok).toBe(false);
    expect(validateDocument(withFields([validField({ extra: true })])).ok).toBe(false);
    expect(
      validateDocument({
        ...validDocument(),
        collections: [
          {
            key: 'koleksi',
            name: 'Koleksi',
            publicRead: false,
            fields: [validField()],
            extra: true,
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateDocument({
        ...validDocument(),
        pages: [{ ...validDocument().pages[0], extra: true }],
      }).ok,
    ).toBe(false);
    expect(
      validateDocument(
        withBlock({
          ...validBlock('link'),
          target: { type: 'url', url: 'https://example.com', extra: true },
        }),
      ).ok,
    ).toBe(false);
  });

  it('rejects unknown block types, invalid themes, and invalid schema versions', () => {
    expect(validateDocument(withBlock({ id: BLOCK_ID, type: 'html', body: '<p>x</p>' })).ok).toBe(
      false,
    );
    expect(validateDocument({ ...validDocument(), theme: 'system' }).ok).toBe(false);
    expect(validateDocument({ ...validDocument(), schemaVersion: 2 }).ok).toBe(false);
  });

  it('enforces page count, block count, and collection field count bounds', () => {
    expect(validateDocument({ ...validDocument(), pages: [] }).ok).toBe(false);
    const eightPages = {
      ...validDocument(),
      pages: Array.from({ length: 8 }, (_, index) => indexedPage(index)),
    };
    expect(validateDocument(eightPages).ok).toBe(true);
    expect(
      validateDocument({
        ...eightPages,
        pages: [...eightPages.pages, indexedPage(8)],
      }).ok,
    ).toBe(false);

    const fortyBlocks = Array.from({ length: 40 }, () => validBlock('divider'));
    const uniqueBlocks = fortyBlocks.map((block, index) => ({
      ...block,
      id: `33333333-3333-4333-8333-${String(index + 1).padStart(12, '0')}`,
    }));
    expect(
      validateDocument({
        ...validDocument(),
        pages: [{ ...validDocument().pages[0], blocks: uniqueBlocks }],
      }).ok,
    ).toBe(true);
    expect(
      validateDocument({
        ...validDocument(),
        pages: [
          {
            ...validDocument().pages[0],
            blocks: [
              ...uniqueBlocks,
              { ...validBlock('divider'), id: '33333333-3333-4333-8333-333333333999' },
            ],
          },
        ],
      }).ok,
    ).toBe(false);

    const twelveFields = Array.from({ length: 12 }, (_, index) =>
      validField({ key: `bidang_${index}`, label: `Bidang ${index}` }),
    );
    expect(validateDocument(withFields(twelveFields)).ok).toBe(true);
    expect(validateDocument(withFields([])).ok).toBe(false);
    expect(
      validateDocument(
        withFields([
          ...twelveFields,
          validField({ key: 'bidang_13', label: 'Bidang 13' }),
        ]),
      ).ok,
    ).toBe(false);
  });

  it('enforces field label, help, key, and select option bounds', () => {
    expect(validateDocument(withFields([validField({ label: '' })])).ok).toBe(false);
    expect(validateDocument(withFields([validField({ label: 'x'.repeat(81) })])).ok).toBe(false);
    expect(validateDocument(withFields([validField({ help: 'x'.repeat(161) })])).ok).toBe(false);
    expect(validateDocument(withFields([validField({ key: 'Nama' })])).ok).toBe(false);
    expect(validateDocument(withFields([validField({ key: '1nama' })])).ok).toBe(false);
    expect(validateDocument(withFields([validField({ key: 'a'.repeat(33) })])).ok).toBe(false);
    expect(validateDocument(withFields([validField({ type: 'select', options: [] })])).ok).toBe(
      false,
    );
    expect(
      validateDocument(withFields([validField({ type: 'select', options: ['Satu', 'Satu'] })])).ok,
    ).toBe(false);
    expect(
      validateDocument(
        withFields([
          validField({
            type: 'select',
            options: Array.from({ length: 21 }, (_, index) => `Opsi ${index}`),
          }),
        ]),
      ).ok,
    ).toBe(false);
    expect(
      validateDocument(withFields([validField({ type: 'select', options: ['x'.repeat(61)] })])).ok,
    ).toBe(false);
    expect(
      validateDocument(withFields([validField({ options: ['Hanya untuk select'] })])).ok,
    ).toBe(false);
    expect(validateDocument(withFields([validField({ type: 'select' })])).ok).toBe(false);
    expect(
      validateDocument(
        withFields([
          validField(),
          validField({ key: 'nama', label: 'Nama lain' }),
        ]),
      ).ok,
    ).toBe(false);
  });

  it('enforces page path, page ID, collection key, and block ID uniqueness and formats', () => {
    expect(
      validateDocument({
        ...validDocument(),
        pages: [{ ...validDocument().pages[0], path: 'awal' }],
      }).ok,
    ).toBe(false);

    const secondPage = {
      id: PAGE_ID_2,
      path: 'tentang-kami',
      title: 'Tentang',
      width: 'wide',
      blocks: [],
    };
    expect(validateDocument({ ...validDocument(), pages: [validDocument().pages[0], secondPage] }).ok).toBe(
      true,
    );
    expect(
      validateDocument({
        ...validDocument(),
        pages: [validDocument().pages[0], { ...secondPage, path: '' }],
      }).ok,
    ).toBe(false);
    expect(
      validateDocument({
        ...validDocument(),
        pages: [validDocument().pages[0], { ...secondPage, path: 'Halaman' }],
      }).ok,
    ).toBe(false);
    expect(
      validateDocument({
        ...validDocument(),
        pages: [validDocument().pages[0], { ...secondPage, path: '-awal' }],
      }).ok,
    ).toBe(false);
    expect(
      validateDocument({
        ...validDocument(),
        pages: [
          validDocument().pages[0],
          { ...secondPage, path: 'a'.repeat(41) },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateDocument({
        ...validDocument(),
        pages: [
          validDocument().pages[0],
          { ...secondPage, id: PAGE_ID },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateDocument({
        ...validDocument(),
        pages: [
          validDocument().pages[0],
          secondPage,
          {
            ...secondPage,
            id: '22222222-2222-4222-8222-222222222223',
            path: 'tentang-kami',
          },
        ],
      }).ok,
    ).toBe(false);

    expect(
      validateDocument({
        ...validDocument(),
        collections: [
          { key: 'koleksi', name: 'A', publicRead: false, fields: [validField()] },
          { key: 'koleksi', name: 'B', publicRead: false, fields: [validField()] },
        ],
      }).ok,
    ).toBe(false);
    expect(validateDocument(withBlock({ ...validBlock('divider'), id: 'not-a-uuid' })).ok).toBe(
      false,
    );
    expect(
      validateDocument(withBlock({ ...validBlock('divider'), id: '11111111-1111-1111-8111-111111111111' })).ok,
    ).toBe(false);
    expect(
      validateDocument({
        ...validDocument(),
        pages: [
          {
            ...validDocument().pages[0],
            blocks: [
              { ...validBlock('divider'), id: BLOCK_ID },
              { ...validBlock('divider'), id: BLOCK_ID },
            ],
          },
        ],
      }).ok,
    ).toBe(false);
  });

  it('validates link URL schemes and page targets structurally', () => {
    const makeLink = (url: string) =>
      withBlock({ ...validBlock('link'), target: { type: 'url', url } });
    expect(validateDocument(makeLink('https://example.com/halaman')).ok).toBe(true);
    expect(validateDocument(makeLink('mailto:halo@example.com')).ok).toBe(true);
    expect(validateDocument(makeLink('tel:+628123456789')).ok).toBe(true);
    expect(validateDocument(makeLink('http://example.com')).ok).toBe(false);
    expect(validateDocument(makeLink('javascript:alert(1)')).ok).toBe(false);
    expect(validateDocument(makeLink('data:text/html,<script>alert(1)</script>')).ok).toBe(false);
    expect(validateDocument(makeLink('//example.com')).ok).toBe(false);
    expect(
      validateDocument(
        withBlock({ ...validBlock('link'), target: { type: 'page', pageId: PAGE_ID_2 } }),
      ).ok,
    ).toBe(true);
    expect(
      validateDocument(
        withBlock({ ...validBlock('link'), target: { type: 'page', pageId: 'bukan-uuid' } }),
      ).ok,
    ).toBe(false);
  });

  it('rejects documents over the 100 KB serialized UTF-8 limit', () => {
    const blocks = Array.from({ length: 40 }, (_, index) => ({
      id: `33333333-3333-4333-8333-${String(index + 1).padStart(12, '0')}`,
      type: 'text' as const,
      body: 'a'.repeat(2000),
    }));
    const pages = Array.from({ length: 8 }, (_, pageIndex) => ({
      id: `22222222-2222-4222-8222-${String(pageIndex + 1).padStart(12, '0')}`,
      path: pageIndex === 0 ? '' : `halaman-${pageIndex}`,
      title: `Halaman ${pageIndex}`,
      width: 'narrow' as const,
      blocks: blocks.map((block, blockIndex) => ({
        ...block,
        id: `33333333-3333-4333-8333-${String(pageIndex * 40 + blockIndex + 1).padStart(12, '0')}`,
      })),
    }));
    const result = validateDocument({ ...validDocument(), pages });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]?.message).toBe(copy.validation.document.size);
    }
    expect(new TextEncoder().encode(JSON.stringify({ ...validDocument(), pages })).length).toBeGreaterThan(
      MAX_DOCUMENT_BYTES,
    );
  });

  it('returns localized issues instead of throwing for non-serializable input', () => {
    const circular: Record<string, unknown> = { a: 1 };
    circular.self = circular;
    const result = validateDocument(circular);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]?.message).toBe(copy.validation.document.invalid);
    }
  });

  it('allows dangling references structurally but reports localized publish issues', () => {
    const document = {
      ...validDocument(),
      collections: [
        { key: 'privat', name: 'Privat', publicRead: false, fields: [validField()] },
        {
          key: 'publik',
          name: 'Publik',
          publicRead: true,
          fields: [validField()],
        },
      ],
      pages: [
        {
          ...validDocument().pages[0],
          blocks: [
            { ...validBlock('form'), id: '33333333-3333-4333-8333-333333333341', collectionKey: 'hilang' },
            { ...validBlock('records'), id: '33333333-3333-4333-8333-333333333342', collectionKey: 'privat', columns: ['nama'] },
            { ...validBlock('records'), id: '33333333-3333-4333-8333-333333333343', collectionKey: 'publik', columns: ['nama', 'tidak_ada'] },
            { ...validBlock('link'), id: '33333333-3333-4333-8333-333333333344', target: { type: 'page', pageId: PAGE_ID_2 } },
            { ...validBlock('link'), id: '33333333-3333-4333-8333-333333333345', target: { type: 'page', pageId: PAGE_ID } },
          ],
        },
      ],
    };

    expect(validateDocument(document).ok).toBe(true);
    const result = validateForPublish(document);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const codes = result.issues.map((issue) => issue.code);
      expect(codes).toContain('missing_collection');
      expect(codes).toContain('collection_not_public');
      expect(codes).toContain('missing_column');
      expect(codes).toContain('missing_link_target');
      expect(codes).toContain('self_link');
      for (const issue of result.issues) {
        expect(issue.pageId).toBe(PAGE_ID);
        expect(issue.blockId).toMatch(/^33333333-/);
        expect(issue.fieldPath.length).toBeGreaterThan(0);
      }
      const byCode = new Map(result.issues.map((issue) => [issue.code, issue]));
      expect(byCode.get('missing_collection')?.message).toBe(
        copy.validation.document.missingCollection,
      );
      expect(byCode.get('collection_not_public')?.message).toBe(
        copy.validation.document.collectionNotPublic,
      );
      expect(byCode.get('missing_column')?.message).toBe(copy.validation.document.missingColumn);
      expect(byCode.get('missing_link_target')?.message).toBe(
        copy.validation.document.missingLinkTarget,
      );
      expect(byCode.get('self_link')?.message).toBe(copy.validation.document.selfLink);
    }
  });

  it('valid references pass validateForPublish', () => {
    const collection = {
      key: 'koleksi',
      name: 'Koleksi',
      publicRead: true,
      fields: [validField()],
    };
    const document = {
      ...validDocument(),
      collections: [collection],
      pages: [
        {
          ...validDocument().pages[0],
          blocks: [
            { ...validBlock('form'), id: '33333333-3333-4333-8333-333333333351' },
            { ...validBlock('records'), id: '33333333-3333-4333-8333-333333333352' },
            {
              ...validBlock('link'),
              id: '33333333-3333-4333-8333-333333333353',
              target: { type: 'page', pageId: PAGE_ID_2 },
            },
          ],
        },
        {
          id: PAGE_ID_2,
          path: 'tujuan',
          title: 'Tujuan',
          width: 'narrow',
          blocks: [],
        },
      ],
    };
    expect(validateForPublish(document).ok).toBe(true);
  });

  it('maps structural publish issues to page and block locations with localized messages', () => {
    const document = {
      ...validDocument(),
      pages: [
        {
          ...validDocument().pages[0],
          blocks: [
            {
              ...validBlock('text'),
              body: 'x'.repeat(2001),
            },
          ],
        },
      ],
    };
    const result = validateForPublish(document);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]?.pageId).toBe(PAGE_ID);
      expect(result.issues[0]?.blockId).toBe(BLOCK_ID);
      expect(result.issues[0]?.fieldPath).toBe('pages.0.blocks.0.body');
      expect(result.issues[0]?.message).toBe(copy.validation.document.tooLong);
    }
  });
});

describe('document factories', () => {
  it('creates a valid empty document with the required defaults', () => {
    const document = createEmptyDocument();
    expect(validateDocument(document).ok).toBe(true);
    expect(document.theme).toBe('lacquer');
    expect(document.schemaVersion).toBe(1);
    expect(document.collections).toEqual([]);
    expect(document.pages).toHaveLength(1);
    expect(document.pages[0]?.path).toBe('');
    expect(document.pages[0]?.title).toBe('Halaman 1');
    expect(document.pages[0]?.width).toBe('narrow');
    expect(document.pages[0]?.blocks).toEqual([]);
  });

  it('creates pages with unique paths and fields with unique keys', () => {
    const first = createPage();
    const second = createPage({ existingPages: [first] });
    const third = createPage({ existingPages: [first, second], title: 'Tentang Kami' });
    const fourth = createPage({ existingPages: [first, second, third], title: 'Tentang Kami' });
    expect(first.path).toBe('');
    expect(new Set([first.path, second.path, third.path, fourth.path]).size).toBe(4);
    expect(third.path).toBe('tentang-kami');
    expect(fourth.path).toBe('tentang-kami-2');

    const defaultCollection = createCollection();
    const collection = createCollection({
      fields: [
        createField('text'),
        createField('text', { existingFields: [createField('text')] }),
        createField('select'),
      ],
    });
    expect(defaultCollection.fields).toEqual([
      { key: 'nama', label: 'Nama', type: 'text', required: true },
    ]);
    expect(collection.fields).toHaveLength(3);
    expect(new Set(collection.fields.map((field) => field.key)).size).toBe(3);
    expect(collection.fields[0]?.key).toBe('teks');
    expect(collection.fields[1]?.key).toBe('teks_2');
    expect(collection.fields[2]?.options?.length).toBeGreaterThan(0);
  });

  it('creates unique collection keys with numeric suffixes', () => {
    const first = createCollection();
    const second = createCollection({ existingCollections: [first] });
    const third = createCollection({ existingCollections: [first, second] });
    expect([first.key, second.key, third.key]).toEqual(['koleksi', 'koleksi_2', 'koleksi_3']);
    expect(second.publicRead).toBe(false);
  });

  it('creating a form block creates a private collection only when none exists', () => {
    const first = createBlock('form', []);
    expect(first.collections).toHaveLength(1);
    expect(first.collections[0]?.publicRead).toBe(false);
    expect(first.collections[0]?.fields).toEqual([
      { key: 'nama', label: 'Nama', type: 'text', required: true },
    ]);
    expect(first.block.type).toBe('form');
    if (first.block.type === 'form') {
      expect(first.block.collectionKey).toBe(first.collections[0]?.key);
    }

    const existing = createCollection({ publicRead: true, name: 'Ada' });
    const reused = createBlock('form', [existing]);
    expect(reused.collections).toHaveLength(1);
    expect(reused.collections[0]?.key).toBe(existing.key);
  });

  it('creating a records block creates a public collection when none is public', () => {
    const privateCollection = createCollection({ publicRead: false });
    const created = createBlock('records', [privateCollection]);
    expect(created.collections).toHaveLength(2);
    const publicCollection = created.collections.find((collection) => collection.publicRead);
    expect(publicCollection).toBeDefined();
    expect(publicCollection?.fields[0]).toEqual({
      key: 'nama',
      label: 'Nama',
      type: 'text',
      required: true,
    });
    expect(created.block.type).toBe('records');
    if (created.block.type === 'records') {
      expect(created.block.collectionKey).toBe(publicCollection?.key);
      expect(created.block.columns).toEqual(['nama']);
    }

    const reused = createBlock('records', [privateCollection, publicCollection!]);
    expect(reused.collections).toHaveLength(2);
    if (reused.block.type === 'records') {
      expect(reused.block.collectionKey).toBe(publicCollection?.key);
    }
  });

  it('factory-generated documents satisfy structural validation', () => {
    const doc = createEmptyDocument();
    const form = createBlock('form', doc.collections);
    const records = createBlock('records', form.collections);
    const heading = createBlock('heading', records.collections);
    const page = {
      ...doc.pages[0]!,
      blocks: [heading.block, form.block, records.block] as Block[],
    };
    const finalDoc: AppDocumentV1 = {
      ...doc,
      collections: records.collections,
      pages: [page],
    };
    expect(validateDocument(finalDoc).ok).toBe(true);
    expect(validateForPublish(finalDoc).ok).toBe(true);
  });
});
