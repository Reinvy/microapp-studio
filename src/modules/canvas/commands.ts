import { copy } from '@/lib/copy';
import type {
  AppDocumentV2,
  Collection,
  Field,
  FieldType,
  PageV2,
  ThemeOverrides,
} from '@/modules/apps/document';
import type {
  Breakpoint,
  CanvasNode,
  ComponentType,
  HoverStyle,
  NodeFrame,
  NodeStyle,
  PropsMap,
} from '@/modules/apps/node-schema';
import {
  FORM_FIELD_NODE_TYPES,
  MAX_COMPONENTS_PER_PAGE,
  MAX_FIELDS_PER_COLLECTION_V2,
  isFormFieldNodeType,
} from '@/modules/apps/node-schema';
import { FIELD_TYPE_TO_FIELD_NODE, isFormFieldNode } from '@/modules/apps/form-binding';
import {
  createFieldNodeFromField,
  createNode,
  createPage,
  defaultCreateId,
  uniqueCollectionKey,
  uniqueFieldKey,
  type CreateId,
} from './factories';
import { isAllowedDirectChild } from './registry';
import { resolveAppearanceAtBreakpoint } from './style';
import {
  countNodes,
  duplicateNodes,
  findNodeById,
  findNodeLocation,
  insertNodesAt,
  isDescendantOf,
  mapNodeById,
  moveNodes,
  regenerateSubtreeIds,
  removeNodes,
  updateNodeProps,
} from './tree';

export interface CommandSuccess {
  ok: true;
  document: AppDocumentV2;
  affectedIds: string[];
  collectionKey?: string;
}

export interface CommandFailure {
  ok: false;
  reason: string;
  code?: 'max_nodes' | 'max_depth' | 'cycle' | 'locked' | 'invalid' | 'field_limit';
}

export type CanvasCommandResult = CommandSuccess | CommandFailure;

function pageOf(doc: AppDocumentV2, pageId: string): PageV2 | undefined {
  return doc.pages.find((p) => p.id === pageId);
}

function replacePage(doc: AppDocumentV2, pageId: string, updater: (page: PageV2) => PageV2): AppDocumentV2 {
  return { ...doc, pages: doc.pages.map((p) => (p.id === pageId ? updater(p) : p)) };
}

function treeFailureMessage(reason: string): { code: CommandFailure['code']; reason: string } {
  switch (reason) {
    case 'max_depth':
      return { code: 'max_depth', reason: copy.canvas.stage.maxDepth };
    case 'locked':
      return { code: 'locked', reason: copy.canvas.inspector.lockLabel };
    case 'cycle':
      return { code: 'cycle', reason: copy.canvas.stage.invalidDrop };
    default:
      return { code: 'invalid', reason: copy.canvas.stage.invalidDrop };
  }
}

export function subtreeContainsForm(node: CanvasNode): boolean {
  if (node.type === 'form') return true;
  return node.children.some((child) => subtreeContainsForm(child));
}

export function findAncestorFormNode(
  pageNodes: readonly CanvasNode[],
  targetId: string | null,
): Extract<CanvasNode, { type: 'form' }> | undefined {
  const walk = (
    list: readonly CanvasNode[],
    current?: Extract<CanvasNode, { type: 'form' }>,
  ): Extract<CanvasNode, { type: 'form' }> | undefined => {
    for (const item of list) {
      if (item.id === targetId) return item.type === 'form' ? item : current;
      const next = item.type === 'form' ? item : current;
      if (item.children.length) {
        const found = walk(item.children, next);
        if (found) return found;
      }
    }
    return undefined;
  };
  return walk(pageNodes);
}

const DEFAULT_FIELD_LABEL: Record<FieldType, string> = {
  text: 'Teks singkat',
  email: 'Email',
  number: 'Angka',
  longText: 'Catatan',
  select: 'Pilihan',
  date: 'Tanggal',
  checkbox: 'Persetujuan',
};

function makeCollectionField(
  fieldType: FieldType,
  existingFields: readonly Field[],
  label?: string,
): Field {
  const keyBases: Record<FieldType, string> = {
    text: 'teks',
    email: 'email',
    number: 'angka',
    longText: 'catatan',
    select: 'pilihan',
    date: 'tanggal',
    checkbox: 'setuju',
  };
  const key = uniqueFieldKey(keyBases[fieldType], existingFields);
  const field: Field = {
    key,
    label: label ?? DEFAULT_FIELD_LABEL[fieldType],
    type: fieldType,
    required: fieldType !== 'checkbox',
  };
  if (fieldType === 'select') field.options = ['Opsi 1', 'Opsi 2'];
  if (fieldType === 'text') field.maxLength = 200;
  if (fieldType === 'longText') field.maxLength = 1000;
  return field;
}

export function createStarterCollection(
  existingCollections: readonly Collection[],
  name = 'Data formulir',
  publicRead = false,
): Collection {
  const key = uniqueCollectionKey('formulir', existingCollections);
  const base: Field[] = [];
  const nama = makeCollectionField('text', base, 'Nama lengkap');
  const email = makeCollectionField('email', [...base, nama], 'Email');
  const pesan = makeCollectionField('longText', [...base, nama, email], 'Pesan / kebutuhan');
  return { key, name, publicRead, fields: [nama, email, pesan] };
}

export function createPublicSampleCollectionData(
  existingCollections: readonly Collection[],
): Collection {
  const key = uniqueCollectionKey('direktori', existingCollections);
  const a = makeCollectionField('text', [], 'Nama item');
  a.key = 'nama_item';
  const b = makeCollectionField('select', [a], 'Kategori');
  b.key = 'kategori';
  b.options = ['Konsultasi', 'Produk', 'Jasa'];
  const c = makeCollectionField('text', [a, b], 'Kota');
  c.key = 'kota';
  return { key, name: 'Direktori publik', publicRead: true, fields: [a, b, c] };
}

export function resolveInsertLocation(
  page: PageV2,
  selectedIds: readonly string[],
  explicitParentId?: string | null,
  explicitIndex?: number,
): { parentId: string | null; index?: number } {
  if (explicitParentId !== undefined) {
    return { parentId: explicitParentId, index: explicitIndex };
  }
  const firstSelected = selectedIds[0];
  if (firstSelected) {
    const loc = findNodeLocation(page.nodes, firstSelected);
    if (loc && loc.node.locked === false) {
      // Insert inside selected container, or after selected leaf within its parent.
      if (loc.node.children !== undefined && isContainerType(loc.node.type)) {
        return { parentId: loc.node.id, index: undefined };
      }
      return { parentId: loc.parent?.id ?? null, index: loc.index + 1 };
    }
  }
  return { parentId: null, index: undefined };
}

function isContainerType(type: ComponentType): boolean {
  return (
    type === 'section' ||
    type === 'container' ||
    type === 'stack' ||
    type === 'grid' ||
    type === 'tabs' ||
    type === 'form'
  );
}

function starterChildrenFor(type: ComponentType, createId: CreateId): CanvasNode[] {
  if (type === 'grid') {
    return [0, 1, 2].map((idx) => {
      const iconNode = createNode('icon', { props: { icon: ['Sparkles', 'Zap', 'ShieldCheck'][idx] ?? 'Star', size: 26, decorative: true } }, createId);
      const h = createNode('heading', { props: { text: `Fitur ${idx + 1}`, level: 3 }, style: { fontSize: 20, fontFamily: 'sans', fontWeight: 600 } }, createId);
      const t = createNode('text', { props: { body: 'Jelaskan manfaat utama fitur ini dengan kalimat singkat dan jelas.' }, style: { fontSize: 14, color: 'muted' } }, createId);
      return createNode(
        'container',
        {
          props: { maxWidth: 'full' },
          style: {
            backgroundColor: 'surface',
            borderWidth: 1,
            borderColor: 'border',
            radius: 10,
            paddingTop: 20,
            paddingBottom: 20,
            paddingLeft: 20,
            paddingRight: 20,
            gap: 12,
          },
          children: [iconNode, h, t],
        },
        createId,
      );
    });
  }
  if (type === 'tabs') {
    const t1 = createNode('text', { props: { body: 'Konten untuk tab pertama. Tarik komponen lain ke area ini.' } }, createId) as CanvasNode;
    const t2 = createNode('text', { props: { body: 'Konten untuk tab kedua yang tampil saat tab dipilih.' } }, createId) as CanvasNode;
    return [{ ...t1, slot: 'tab-1' }, { ...t2, slot: 'tab-2' }];
  }
  return [];
}

export interface InsertComponentOptions {
  type: ComponentType;
  pageId: string;
  selectedIds?: readonly string[];
  targetParentId?: string | null;
  index?: number;
  slot?: string;
  collectionKey?: string;
  createId?: CreateId;
}

export function insertComponentAt(doc: AppDocumentV2, opts: InsertComponentOptions): CanvasCommandResult {
  const page = pageOf(doc, opts.pageId);
  if (!page) return { ok: false, reason: copy.canvas.stage.invalidDrop, code: 'invalid' };
  const createId = opts.createId ?? defaultCreateId;
  const loc = resolveInsertLocation(page, opts.selectedIds ?? [], opts.targetParentId, opts.index);

  if (countNodes(page.nodes) >= MAX_COMPONENTS_PER_PAGE) {
    return { ok: false, reason: copy.canvas.stage.maxNodes, code: 'max_nodes' };
  }

  let collections = [...doc.collections];
  let nodeToInsert: CanvasNode;
  let formCollectionKey: string | undefined = opts.collectionKey;

  if (isFormFieldNodeType(opts.type)) {
    const existingForm = loc.parentId ? findAncestorFormNode(page.nodes, loc.parentId) : undefined;
    if (existingForm) {
      const collectionKey = existingForm.props.collectionKey;
      const colIndex = collections.findIndex((c) => c.key === collectionKey);
      if (colIndex === -1) {
        return { ok: false, reason: copy.render.validation.missingCollection, code: 'invalid' };
      }
      const collection = collections[colIndex]!;
      const expectedType = fieldTypeForNodeType(opts.type);
      const alreadyBound = new Set<string>();
      const collectBound = (list: readonly CanvasNode[]): void => {
        for (const n of list) {
          if (isFormFieldNode(n)) alreadyBound.add(n.props.fieldKey);
          if (n.children.length) collectBound(n.children);
        }
      };
      collectBound(existingForm.children);

      const freeExisting = collection.fields.find(
        (f) => f.type === expectedType && !alreadyBound.has(f.key),
      );
      let field = freeExisting;
      if (!field) {
        if (collection.fields.length >= MAX_FIELDS_PER_COLLECTION_V2) {
          return {
            ok: false,
            reason: 'Batas 24 bidang per koleksi telah tercapai.',
            code: 'field_limit',
          };
        }
        field = makeCollectionField(expectedType, collection.fields);
        collections = collections.map((c, i) =>
          i === colIndex ? { ...c, fields: [...c.fields, field!] } : c,
        );
      }
      nodeToInsert = createFieldNodeFromField(field, createId);
    } else {
      // Outside any form: create or choose a collection field and auto-wrap in a Form container.
      let targetCollection: Collection | undefined = opts.collectionKey
        ? collections.find((c) => c.key === opts.collectionKey)
        : undefined;
      if (!targetCollection) {
        targetCollection = collections.find((c) =>
          c.fields.some((f) => f.type === fieldTypeForNodeType(opts.type)),
        );
      }
      if (!targetCollection) {
        targetCollection = createStarterCollection(collections, 'Data formulir', false);
        // Keep only matching field plus basic essentials? Keep 3-field starter only for form container;
        // for single field drop create a focused 1-field collection instead so no surprise fields.
        const singleField = makeCollectionField(fieldTypeForNodeType(opts.type), []);
        targetCollection = { ...targetCollection, fields: [singleField] };
        collections = [...collections, targetCollection];
      } else {
        if (targetCollection.fields.length >= MAX_FIELDS_PER_COLLECTION_V2) {
          return { ok: false, reason: 'Batas 24 bidang per koleksi telah tercapai.', code: 'field_limit' };
        }
        const newField = makeCollectionField(fieldTypeForNodeType(opts.type), targetCollection.fields);
        targetCollection = { ...targetCollection, fields: [...targetCollection.fields, newField] };
        collections = collections.map((c) => (c.key === targetCollection!.key ? targetCollection! : c));
      }
      const addedField = targetCollection.fields[targetCollection.fields.length - 1]!;
      const innerField = createFieldNodeFromField(addedField, createId);
      const formProps = {
        collectionKey: targetCollection.key,
      };
      const formNode = createNode(
        'form',
        {
          props: formProps,
          children: [innerField],
          style: {
            direction: 'column',
            gap: 16,
            backgroundColor: 'surface',
            borderWidth: 1,
            borderColor: 'border',
            radius: 8,
            paddingTop: 20,
            paddingBottom: 20,
            paddingLeft: 20,
            paddingRight: 20,
          },
        },
        createId,
      );
      nodeToInsert = formNode;
    }
  } else {
    let children: CanvasNode[] = [];

    if (opts.type === 'form') {
      let collection = formCollectionKey
        ? collections.find((c) => c.key === formCollectionKey)
        : collections[0];
      if (!collection) {
        collection = createStarterCollection(collections);
        collections = [...collections, collection];
      }
      formCollectionKey = collection.key;
      const bound = collection.fields.map((f) => createFieldNodeFromField(f, createId));
      children = bound;
    } else if (opts.type === 'records') {
      const publicCol: Collection | undefined =
        (opts.collectionKey
          ? collections.find((c: Collection) => c.key === opts.collectionKey && c.publicRead)
          : undefined) || collections.find((c: Collection) => c.publicRead);
      const publicKey: string = publicCol?.key ?? '';
      const columns: string[] = publicCol ? publicCol.fields.slice(0, 4).map((f) => f.key) : [];
      const node = createNode(
        'records',
        { props: { collectionKey: publicKey, columns }, children },
        createId,
      );
      return insertPreparedNode(doc, page.id, node, loc.parentId, loc.index, opts.slot, collections, publicKey);
    } else if (opts.type === 'stat') {
      const publicCol = collections.find((c) => c.publicRead);
      if (publicCol) {
        nodeToInsert = createNode(
          'stat',
          { props: { source: 'collectionCount', collectionKey: publicCol.key, label: publicCol.name } },
          createId,
        );
        return insertPreparedNode(doc, page.id, nodeToInsert, loc.parentId, loc.index, opts.slot, collections);
      }
      nodeToInsert = createNode('stat', { props: { source: 'manual' } }, createId);
      return insertPreparedNode(doc, page.id, nodeToInsert, loc.parentId, loc.index, opts.slot, collections);
    }

    if (opts.type === 'grid') {
      children = starterChildrenFor('grid', createId);
    } else if (opts.type === 'tabs') {
      children = starterChildrenFor('tabs', createId);
    } else if (opts.type === 'link') {
      const otherPage = doc.pages.find((p) => p.id !== page.id);
      const target = otherPage
        ? { type: 'page' as const, pageId: otherPage.id }
        : { type: 'url' as const, url: '' };
      nodeToInsert = createNode('link', { props: { target } }, createId);
      return insertPreparedNode(doc, page.id, nodeToInsert, loc.parentId, loc.index, opts.slot, collections);
    }

    nodeToInsert = createNode(
      opts.type,
      {
        ...(children.length ? { children } : {}),
        ...(opts.type === 'form' && formCollectionKey ? { props: { collectionKey: formCollectionKey } as Partial<PropsMap['form']> } : {}),
      },
      createId,
    );

    if (opts.type === 'grid') {
      nodeToInsert = {
        ...nodeToInsert,
        style: { ...(nodeToInsert.style ?? {}), columns: 1 },
        responsive: {
          ...(nodeToInsert.responsive ?? {}),
          tablet: { style: { columns: 2 } },
          desktop: { style: { columns: 3 } },
        },
      };
    }
  }

  return insertPreparedNode(doc, page.id, nodeToInsert, loc.parentId, loc.index, opts.slot, collections, formCollectionKey);
}

function insertPreparedNode(
  doc: AppDocumentV2,
  pageId: string,
  node: CanvasNode,
  parentId: string | null,
  index: number | undefined,
  slot: string | undefined,
  collections: Collection[],
  collectionKey?: string,
): CanvasCommandResult {
  const prepared = slot ? ({ ...node, slot } as CanvasNode) : node;
  // Prevent nested form insertion (direct or inside an inserted subtree).
  if (parentId && subtreeContainsForm(prepared)) {
    const page = pageOf(doc, pageId)!;
    if (findAncestorFormNode(page.nodes, parentId)) {
      return { ok: false, reason: copy.render.validation.nestedForm, code: 'invalid' };
    }
  }

  // If target container disallows this child (e.g. form -> records), place after the container in its parent instead.
  const pageBefore = pageOf(doc, pageId)!;
  let effectiveParentId = parentId;
  let effectiveIndex = index;
  if (parentId) {
    const targetParent = findNodeById(pageBefore.nodes, parentId);
    if (targetParent && !isAllowedDirectChild(targetParent.type, prepared.type)) {
      const pLoc = findNodeLocation(pageBefore.nodes, targetParent.id)!;
      effectiveParentId = pLoc.parent?.id ?? null;
      effectiveIndex = pLoc.index + 1;
    }
  }

  const result = insertNodesAt(pageBefore.nodes, effectiveParentId, [prepared], effectiveIndex);
  if (!result.ok) {
    const fail = treeFailureMessage(result.reason);
    return { ok: false, reason: fail.reason, code: fail.code };
  }

  const updated = replacePage({ ...doc, collections }, pageId, (page) => ({
    ...page,
    nodes: result.nodes,
  }));

  const newPage = pageOf(updated, pageId)!;
  if (countNodes(newPage.nodes) > MAX_COMPONENTS_PER_PAGE) {
    return { ok: false, reason: copy.canvas.stage.maxNodes, code: 'max_nodes' };
  }

  const targetId = nodeRootInsertedId(prepared);
  return {
    ok: true,
    document: updated,
    affectedIds: [targetId],
    ...(collectionKey !== undefined ? { collectionKey } : {}),
  };
}

function nodeRootInsertedId(node: CanvasNode): string {
  return node.id;
}

function fieldTypeForNodeType(type: ComponentType): FieldType {
  switch (type) {
    case 'fieldEmail': return 'email';
    case 'fieldNumber': return 'number';
    case 'fieldTextarea': return 'longText';
    case 'fieldSelect':
    case 'fieldRadio': return 'select';
    case 'fieldCheckbox': return 'checkbox';
    case 'fieldDate': return 'date';
    default: return 'text';
  }
}

export function insertPresetAt(
  doc: AppDocumentV2,
  preset: 'hero' | 'features3' | 'ctaBanner' | 'contactForm' | 'statsStrip' | 'faq' | 'footer',
  options: { pageId: string; targetParentId?: string | null; index?: number },
  createId: CreateId = defaultCreateId,
): CanvasCommandResult {
  const page = pageOf(doc, options.pageId);
  if (!page) return { ok: false, reason: copy.canvas.stage.invalidDrop, code: 'invalid' };

  if (preset === 'contactForm') {
    if (options.targetParentId && findAncestorFormNode(page.nodes, options.targetParentId)) {
      return { ok: false, reason: copy.render.validation.nestedForm, code: 'invalid' };
    }
    const section = createNode(
      'section',
      {
        props: { maxWidth: 'xl' },
        children: [
          createNode('heading', { props: { text: 'Hubungi tim kami', level: 2 } }, createId),
          createNode(
            'grid',
            {
              style: { columns: 1, gap: 32, align: 'start' },
              children: [
                createNode(
                  'text',
                  { props: { body: 'Ceritakan kebutuhan Anda. Kami akan merespons dengan langkah yang jelas.' } },
                  createId,
                ),
                // Placeholder empty container; real form inserted via insertComponentAt right after section insert.
              ],
            },
            createId,
          ),
        ],
      },
      createId,
    );
    // Build deterministic two-column section with a form inserted inside right column.
    const working = insertPreparedNode(doc, options.pageId, section, options.targetParentId ?? null, options.index, undefined, doc.collections);
    if (!working.ok) return working;
    // Remove placeholder text from grid and insert form into right column.
    const insertedSection = working.document.pages.find((p) => p.id === options.pageId)!.nodes.find((n) => n.id === section.id)!;
    const grid = findFirstByType(insertedSection.children, 'grid');
    if (!grid) return { ok: false, reason: copy.canvas.stage.invalidDrop, code: 'invalid' };
    let nextDoc = replacePage(working.document, options.pageId, (p) => ({
      ...p,
      nodes: removeNodes(p.nodes, [grid.children[0]!.id]).nodes,
    }));
    nextDoc = {
      ...nextDoc,
      pages: nextDoc.pages.map((p) =>
        p.id === options.pageId
          ? {
              ...p,
              nodes: mapNodeById(p.nodes, grid.id, (g) => ({
                ...g,
                responsive: { tablet: { style: { columns: 1 } }, desktop: { style: { columns: 2 } } },
              })) as CanvasNode[],
            }
          : p,
      ),
    };
    const formResult = insertComponentAt(nextDoc, {
      type: 'form',
      pageId: options.pageId,
      targetParentId: grid.id,
      createId,
    });
    if (!formResult.ok) return formResult;
    return { ok: true, document: formResult.document, affectedIds: [section.id] };
  }

  let rootNode: CanvasNode;
  if (preset === 'hero') {
    const badge = createNode('badge', { props: { text: 'Baru di MicroApp Studio', tone: 'primary' } }, createId);
    const h1 = createNode(
      'heading',
      { props: { text: 'Wujudkan ide Anda jadi aplikasi yang bekerja.', level: 1 }, style: { fontSize: 48, lineHeight: 1.1 } },
      createId,
    );
    const body = createNode(
      'text',
      { props: { body: 'Susun halaman, formulir, dan direktori sesuai gaya merek Anda tanpa menulis satu baris kode pun.' }, style: { fontSize: 18, color: 'muted' } },
      createId,
    );
    const ctaRow = createNode(
      'stack',
      {
        style: { direction: 'row', gap: 12, wrap: 'wrap', align: 'center' },
        children: [
          createNode('button', { props: { label: 'Mulai sekarang', variant: 'primary', size: 'lg', action: { kind: 'none' } } }, createId),
          createNode('button', { props: { label: 'Pelajari lebih lanjut', variant: 'outline', size: 'lg', action: { kind: 'none' } } }, createId),
        ],
      },
      createId,
    );
    rootNode = createNode(
      'section',
      {
        props: { maxWidth: 'xl' },
        style: { direction: 'column', gap: 24, align: 'start', paddingTop: 64, paddingBottom: 64 },
        children: [badge, h1, body, ctaRow],
      },
      createId,
    );
  } else if (preset === 'features3') {
    const h2 = createNode('heading', { props: { text: 'Kenapa memilih kami?', level: 2 } }, createId);
    const gridInsertChildren = starterChildrenFor('grid', createId);
    const grid = createNode(
      'grid',
      {
        style: { columns: 1, gap: 20 },
        children: gridInsertChildren,
      },
      createId,
    ) as CanvasNode;
    const gridResponsive: CanvasNode = {
      ...grid,
      responsive: { tablet: { style: { columns: 2 } }, desktop: { style: { columns: 3 } } },
    };
    rootNode = createNode('section', { props: { maxWidth: 'xl' }, children: [h2, gridResponsive] }, createId);
  } else if (preset === 'ctaBanner') {
    const h2 = createNode('heading', { props: { text: 'Siap mengambil langkah berikutnya?', level: 2, }, style: { color: 'onPrimary' } }, createId);
    const t = createNode('text', { props: { body: 'Klik tombol di bawah ini untuk menghubungi kami langsung.' }, style: { color: 'onPrimary' } }, createId);
    const b = createNode('button', { props: { label: 'Hubungi kami', variant: 'secondary', action: { kind: 'none' } } }, createId);
    rootNode = createNode(
      'section',
      {
        props: { maxWidth: 'xl' },
        style: { backgroundColor: 'primary', radius: 16, paddingTop: 40, paddingBottom: 40, paddingLeft: 32, paddingRight: 32, gap: 16 },
        children: [h2, t, b],
      },
      createId,
    );
  } else if (preset === 'statsStrip') {
    const stats = ['120+', '99%', '24 jam'].map((value, idx) =>
      createNode(
        'stat',
        { props: { source: 'manual', manualValue: value, label: ['Proyek selesai', 'Kepuasan klien', 'Waktu respons'][idx] ?? 'Metrik' } },
        createId,
      ),
    );
    const grid = createNode('grid', { style: { columns: 1, gap: 16 }, children: stats }, createId);
    const gridR: CanvasNode = { ...grid, responsive: { tablet: { style: { columns: 3 } }, desktop: { style: { columns: 3 } } } };
    rootNode = createNode('section', { props: { maxWidth: 'wide' }, children: [gridR] }, createId);
  } else if (preset === 'faq') {
    rootNode = createNode(
      'section',
      {
        props: { maxWidth: 'narrow' },
        children: [
          createNode('heading', { props: { text: 'Pertanyaan yang sering diajukan', level: 2 } }, createId),
          createNode('accordion', {}, createId),
        ],
      },
      createId,
    );
  } else {
    rootNode = createNode(
      'section',
      {
        props: { maxWidth: 'full' },
        style: { backgroundColor: 'surface', borderWidth: 1, borderColor: 'border', paddingTop: 24, paddingBottom: 24 },
        children: [
          createNode('navMenu', { props: { source: 'auto' } }, createId),
          createNode('text', { props: { body: '© 2026 Brand Anda. Seluruh hak cipta dilindungi.' }, style: { fontSize: 14, color: 'muted' } }, createId),
        ],
      },
      createId,
    );
  }

  return insertPreparedNode(doc, options.pageId, rootNode, options.targetParentId ?? null, options.index, undefined, doc.collections);
}

function findFirstByType(nodes: readonly CanvasNode[], type: ComponentType): CanvasNode | undefined {
  for (const n of nodes) {
    if (n.type === type) return n;
    const nested = findFirstByType(n.children, type);
    if (nested) return nested;
  }
  return undefined;
}

export function updateNodePropsCommand(
  doc: AppDocumentV2,
  pageId: string,
  nodeIds: readonly string[],
  patch: Record<string, unknown>,
): AppDocumentV2 {
  return replacePage(doc, pageId, (page) => {
    let nodes = page.nodes;
    for (const id of nodeIds) nodes = updateNodeProps(nodes, id, patch as never);
    return { ...page, nodes };
  });
}

export function updateNodeStyleCommand(
  doc: AppDocumentV2,
  pageId: string,
  nodeIds: readonly string[],
  patch: Partial<NodeStyle>,
  breakpoint: Breakpoint = 'mobile',
): AppDocumentV2 {
  return replacePage(doc, pageId, (page) => {
    const ids = new Set(nodeIds);
    const walk = (list: readonly CanvasNode[]): CanvasNode[] =>
      list.map((node) => {
        const children = node.children.length ? walk(node.children) : node.children;
        if (!ids.has(node.id)) return children === node.children ? node : ({ ...node, children } as CanvasNode);
        if (breakpoint === 'mobile') {
          return { ...node, style: { ...(node.style ?? {}), ...patch }, children } as CanvasNode;
        }
        const prevBp = node.responsive?.[breakpoint] ?? {};
        return {
          ...node,
          responsive: {
            ...(node.responsive ?? {}),
            [breakpoint]: { ...prevBp, style: { ...(prevBp.style ?? {}), ...patch } },
          },
          children,
        } as CanvasNode;
      });
    return { ...page, nodes: walk(page.nodes) };
  });
}

export function updateNodeHoverCommand(
  doc: AppDocumentV2,
  pageId: string,
  nodeIds: readonly string[],
  hover: HoverStyle | undefined,
): AppDocumentV2 {
  return replacePage(doc, pageId, (page) => ({
    ...page,
    nodes: mapNodesMulti(page.nodes, nodeIds, (node) => ({
      ...node,
      ...(hover ? { hoverStyle: { ...(node.hoverStyle ?? {}), ...hover } } : { hoverStyle: undefined }),
    })) as CanvasNode[],
  }));
}

export function updateNodeFrameCommand(
  doc: AppDocumentV2,
  pageId: string,
  nodeIds: readonly string[],
  patch: Partial<NodeFrame>,
  breakpoint: Breakpoint = 'mobile',
): AppDocumentV2 {
  return replacePage(doc, pageId, (page) => {
    const ids = new Set(nodeIds);
    const walk = (list: readonly CanvasNode[]): CanvasNode[] =>
      list.map((node) => {
        const children = node.children.length ? walk(node.children) : node.children;
        if (!ids.has(node.id)) return children === node.children ? node : ({ ...node, children } as CanvasNode);
        if (breakpoint === 'mobile') {
          return { ...node, frame: { ...(node.frame ?? {}), ...patch }, children } as CanvasNode;
        }
        const prevBp = node.responsive?.[breakpoint] ?? {};
        return {
          ...node,
          responsive: {
            ...(node.responsive ?? {}),
            [breakpoint]: { ...prevBp, frame: { ...(prevBp.frame ?? {}), ...patch } },
          },
          children,
        } as CanvasNode;
      });
    return { ...page, nodes: walk(page.nodes) };
  });
}

export function resetBreakpointOverrideCommand(
  doc: AppDocumentV2,
  pageId: string,
  nodeIds: readonly string[],
  breakpoint: Exclude<Breakpoint, 'mobile'>,
): AppDocumentV2 {
  return replacePage(doc, pageId, (page) => ({
    ...page,
    nodes: mapNodesMulti(page.nodes, nodeIds, (node) => {
      if (!node.responsive) return node;
      const rest = { ...node.responsive };
      delete rest[breakpoint];
      return {
        ...node,
        responsive: Object.keys(rest).length ? rest : undefined,
      } as CanvasNode;
    }) as CanvasNode[],
  }));
}

function mapNodesMulti(
  nodes: readonly CanvasNode[],
  ids: readonly string[],
  updater: (node: CanvasNode) => CanvasNode,
): CanvasNode[] {
  let next = [...nodes];
  for (const id of ids) next = mapNodeById(next, id, updater);
  return next;
}

export function removeComponentsCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
): { document: AppDocumentV2; removedCount: number; lockedBlocked: boolean } {
  let lockedBlocked = false;
  const result = replacePage(doc, pageId, (page) => {
    const r = removeNodes(page.nodes, ids, { respectLock: true });
    lockedBlocked = r.skippedLocked.length > 0;
    return { ...page, nodes: r.nodes };
  });
  return { document: result, removedCount: ids.length, lockedBlocked };
}

export function duplicateComponentsCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  createId: CreateId = defaultCreateId,
): { document: AppDocumentV2; newIds: string[] } {
  const page = pageOf(doc, pageId);
  if (!page) return { document: doc, newIds: [] };
  const res = duplicateNodes(page.nodes, ids, createId);
  return {
    document: replacePage(doc, pageId, (p) => ({ ...p, nodes: res.nodes })),
    newIds: res.newIds,
  };
}

export function extractTopSelectedNodes(
  pageNodes: readonly CanvasNode[],
  ids: readonly string[],
): CanvasNode[] {
  const out: CanvasNode[] = [];
  for (const id of ids) {
    const loc = findNodeLocation(pageNodes, id);
    if (!loc) continue;
    if (loc.ancestors.some((a) => ids.includes(a.id))) continue;
    out.push(structuredClone(loc.node));
  }
  return out;
}

export function pasteComponentsCommand(
  doc: AppDocumentV2,
  pageId: string,
  clipboard: readonly CanvasNode[],
  options: { targetParentId?: string | null; index?: number; slot?: string; createId?: CreateId } = {},
): CanvasCommandResult {
  if (clipboard.length === 0) return { ok: false, reason: copy.canvas.stage.paste, code: 'invalid' };
  const page = pageOf(doc, pageId);
  if (!page) return { ok: false, reason: copy.canvas.stage.invalidDrop, code: 'invalid' };
  const createId = options.createId ?? defaultCreateId;
  const parentId = options.targetParentId ?? null;
  if (parentId && clipboard.some((node) => subtreeContainsForm(node))) {
    if (findAncestorFormNode(page.nodes, parentId)) {
      return { ok: false, reason: copy.render.validation.nestedForm, code: 'invalid' };
    }
  }
  const freshNodes = clipboard.map((n) => regenerateSubtreeIds(n, createId));
  const inserted = insertNodesAt(page.nodes, parentId, freshNodes, options.index);
  if (!inserted.ok) {
    const fail = treeFailureMessage(inserted.reason);
    return { ok: false, reason: fail.reason, code: fail.code };
  }
  const updated = replacePage(doc, pageId, (p) => ({ ...p, nodes: inserted.nodes }));
  const total = countNodes(pageOf(updated, pageId)!.nodes);
  if (total > MAX_COMPONENTS_PER_PAGE) {
    return { ok: false, reason: copy.canvas.stage.maxNodes, code: 'max_nodes' };
  }
  return { ok: true, document: updated, affectedIds: freshNodes.map((n) => n.id) };
}

export function moveComponentsCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  targetParentId: string | null,
  targetIndex: number,
  slot?: string,
): CanvasCommandResult {
  const page = pageOf(doc, pageId);
  if (!page) return { ok: false, reason: copy.canvas.stage.invalidDrop, code: 'invalid' };
  // Prevent moving a form (or subtree containing a form) into itself/another form.
  if (targetParentId && findAncestorFormNode(page.nodes, targetParentId)) {
    for (const id of ids) {
      const loc = findNodeLocation(page.nodes, id);
      if (loc && subtreeContainsForm(loc.node)) {
        return { ok: false, reason: copy.render.validation.nestedForm, code: 'invalid' };
      }
    }
  }
  const res = moveNodes(page.nodes, ids, targetParentId, targetIndex, slot);
  if (!res.ok) {
    const fail = treeFailureMessage(res.reason);
    return { ok: false, reason: fail.reason, code: fail.code };
  }
  return {
    ok: true,
    document: replacePage(doc, pageId, (p) => ({ ...p, nodes: res.nodes })),
    affectedIds: [...ids],
  };
}

export function reorderComponentCommand(
  doc: AppDocumentV2,
  pageId: string,
  id: string,
  direction: 'up' | 'down' | 'front' | 'back',
): AppDocumentV2 {
  const page = pageOf(doc, pageId);
  if (!page) return doc;
  const loc = findNodeLocation(page.nodes, id);
  if (!loc || loc.node.locked) return doc;
  const siblings = loc.siblings;
  let targetIndex = loc.index;
  if (direction === 'up') targetIndex = Math.max(0, loc.index - 1);
  else if (direction === 'down') targetIndex = Math.min(siblings.length - 1, loc.index + 1);
  else if (direction === 'front') targetIndex = siblings.length - 1;
  else targetIndex = 0;
  if (targetIndex === loc.index) return doc;
  const nextSiblings = [...siblings];
  const [item] = nextSiblings.splice(loc.index, 1);
  nextSiblings.splice(targetIndex, 0, item!);
  const parentId = loc.parent?.id ?? null;
  const nodes = replaceChildrenAt(page.nodes, parentId, nextSiblings);
  return replacePage(doc, pageId, (p) => ({ ...p, nodes }));
}

function replaceChildrenAt(
  nodes: readonly CanvasNode[],
  parentId: string | null,
  children: CanvasNode[],
): CanvasNode[] {
  if (parentId === null) return children;
  return nodes.map((node) => {
    if (node.id === parentId) return { ...node, children } as CanvasNode;
    if (node.children.length) return { ...node, children: replaceChildrenAt(node.children, parentId, children) } as CanvasNode;
    return node;
  });
}

export function wrapComponentsCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  wrapperType: 'stack' | 'container' | 'grid' = 'stack',
  createId: CreateId = defaultCreateId,
): CanvasCommandResult {
  const page = pageOf(doc, pageId);
  if (!page) return { ok: false, reason: copy.canvas.stage.invalidDrop };
  const locs = ids
    .map((id) => findNodeLocation(page.nodes, id))
    .filter((l): l is NonNullable<typeof l> => Boolean(l) && !l!.node.locked);
  if (locs.length === 0) return { ok: false, reason: copy.canvas.inspector.lockLabel };
  const parentId = locs[0]!.parent?.id ?? null;
  // Keep only same-parent top-level nodes for safe wrap.
  const sameParent = locs.filter((l) => (l.parent?.id ?? null) === parentId && !l.ancestors.some((a) => ids.includes(a.id)));
  if (sameParent.length === 0) return { ok: false, reason: copy.canvas.stage.invalidDrop };

  const toWrapIds = sameParent.map((l) => l.node.id);
  const minIndex = Math.min(...sameParent.map((l) => l.index));
  const wrappedChildren = extractTopSelectedNodes(page.nodes, toWrapIds);
  const afterRemove = removeNodes(page.nodes, toWrapIds, { respectLock: true }).nodes;
  const wrapper = createNode(
    wrapperType,
    { children: wrappedChildren, ...(wrapperType === 'grid' ? { style: { columns: 1 } } : {}) },
    createId,
  );
  const withWrapper = insertNodesAt(afterRemove, parentId, [wrapper], minIndex);
  if (!withWrapper.ok) return { ok: false, reason: copy.canvas.stage.invalidDrop };
  return {
    ok: true,
    document: replacePage(doc, pageId, (p) => ({ ...p, nodes: withWrapper.nodes })),
    affectedIds: [wrapper.id],
  };
}

export function toggleNodeFlagsCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  flag: 'hidden' | 'locked',
): AppDocumentV2 {
  const page = pageOf(doc, pageId);
  if (!page) return doc;
  const allTrue = ids.every((id) => findNodeById(page.nodes, id)?.[flag]);
  return replacePage(doc, pageId, (p) => ({
    ...p,
    nodes: mapNodesMulti(p.nodes, ids, (n) => ({ ...n, [flag]: !allTrue })) as CanvasNode[],
  }));
}

export function setPositionModeCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  positioned: boolean,
  positions?: Record<string, { x: number; y: number; width: number }>,
): AppDocumentV2 {
  return updateNodeFrameMulti(doc, pageId, ids, (node, idx) => {
    if (positioned) {
      const p = positions?.[node.id];
      return {
        positioned: true,
        x: p?.x ?? (node.frame?.x ?? 24 + idx * 24),
        y: p?.y ?? (node.frame?.y ?? 24 + idx * 48),
        width: p?.width ?? node.frame?.width ?? 320,
      };
    }
    return { positioned: false, x: undefined, y: undefined, width: undefined, height: undefined };
  });
}

function updateNodeFrameMulti(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  build: (node: CanvasNode, idx: number) => Partial<NodeFrame>,
): AppDocumentV2 {
  return replacePage(doc, pageId, (page) => {
    let nodes = [...page.nodes];
    ids.forEach((id, idx) => {
      nodes = mapNodeById(nodes, id, (node) => ({
        ...node,
        frame: { ...(node.frame ?? {}), ...build(node, idx) },
      }));
    });
    return { ...page, nodes };
  });
}

/**
 * Moves free-positioned nodes by a logical delta (already divided by canvas zoom).
 * Only nodes whose effective frame at `breakpoint` is `positioned` are changed; locked
 * and flow nodes are left untouched. When `snapSize` is set, the resulting x/y snap to
 * that grid. Flow reordering is intentionally handled by `moveComponentsCommand`.
 */
export function movePositionedComponentsCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  dx: number,
  dy: number,
  options: { breakpoint?: Breakpoint; snapSize?: number } = {},
): AppDocumentV2 {
  const breakpoint = options.breakpoint ?? 'mobile';
  const snapSize =
    options.snapSize !== undefined && options.snapSize > 0 ? options.snapSize : undefined;
  if (ids.length === 0 || (dx === 0 && dy === 0)) return doc;
  let next = doc;
  for (const id of ids) {
    const page = pageOf(next, pageId);
    if (!page) return next;
    const loc = findNodeLocation(page.nodes, id);
    if (!loc || loc.node.locked) continue;
    const effectiveFrame = resolveAppearanceAtBreakpoint(loc.node, breakpoint).frame;
    if (!effectiveFrame.positioned) continue;
    let x = (effectiveFrame.x ?? 0) + dx;
    let y = (effectiveFrame.y ?? 0) + dy;
    if (snapSize) {
      x = Math.round(x / snapSize) * snapSize;
      y = Math.round(y / snapSize) * snapSize;
    }
    next = updateNodeFrameCommand(next, pageId, [id], { x, y }, breakpoint);
  }
  return next;
}

export function nudgeComponentsCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  dx: number,
  dy: number,
  breakpoint: Breakpoint = 'mobile',
): AppDocumentV2 {
  const page = pageOf(doc, pageId);
  if (!page) return doc;
  const idsSet = new Set(ids);
  const walk = (list: readonly CanvasNode[]): CanvasNode[] =>
    list.map((node) => {
      const children = node.children.length ? walk(node.children) : node.children;
      if (!idsSet.has(node.id) || node.locked) return { ...node, children } as CanvasNode;
      if (breakpoint === 'mobile') {
        const f = node.frame ?? {};
        if (!f.positioned) return node;
        return {
          ...node,
          frame: { ...f, x: Math.round((f.x ?? 0) + dx), y: Math.round((f.y ?? 0) + dy) },
          children,
        } as CanvasNode;
      }
      const prev = node.responsive?.[breakpoint] ?? {};
      const prevFrame: NodeFrame = { ...(node.frame ?? {}), ...(prev.frame ?? {}) };
      if (!prevFrame.positioned) return node;
      return {
        ...node,
        responsive: {
          ...(node.responsive ?? {}),
          [breakpoint]: {
            ...prev,
            frame: { ...prevFrame, x: Math.round((prevFrame.x ?? 0) + dx), y: Math.round((prevFrame.y ?? 0) + dy) },
          },
        },
        children,
      } as CanvasNode;
    });
  return replacePage(doc, pageId, (p) => ({ ...p, nodes: walk(p.nodes) }));
}

export function alignComponentsCommand(
  doc: AppDocumentV2,
  pageId: string,
  ids: readonly string[],
  mode: 'left' | 'centerX' | 'right' | 'top' | 'middleY' | 'bottom',
): AppDocumentV2 {
  const page = pageOf(doc, pageId);
  if (!page) return doc;
  const locs = ids
    .map((id) => findNodeLocation(page.nodes, id))
    .filter((l): l is NonNullable<typeof l> => Boolean(l && l.node.frame?.positioned && !l.node.locked));
  if (locs.length < 2) return doc;
  const bounds = locs.map((l) => ({
    id: l.node.id,
    x: l.node.frame?.x ?? 0,
    y: l.node.frame?.y ?? 0,
    w: l.node.frame?.width ?? 200,
    h: l.node.frame?.height ?? 48,
  }));
  const minX = Math.min(...bounds.map((b) => b.x));
  const maxR = Math.max(...bounds.map((b) => b.x + b.w));
  const centerX = (minX + maxR) / 2;
  const minY = Math.min(...bounds.map((b) => b.y));
  const maxB = Math.max(...bounds.map((b) => b.y + b.h));
  const centerY = (minY + maxB) / 2;

  let next = [...page.nodes];
  for (const b of bounds) {
    const patch: Partial<NodeFrame> =
      mode === 'left' ? { x: minX }
        : mode === 'centerX' ? { x: Math.round(centerX - b.w / 2) }
          : mode === 'right' ? { x: Math.round(maxR - b.w) }
            : mode === 'top' ? { y: minY }
              : mode === 'middleY' ? { y: Math.round(centerY - b.h / 2) }
                : { y: Math.round(maxB - b.h) };
    next = mapNodeById(next, b.id, (n) => ({ ...n, frame: { ...(n.frame ?? {}), ...patch } }));
  }
  return replacePage(doc, pageId, (p) => ({ ...p, nodes: next }));
}

// ---------- Page operations (never rewrite existing public paths on reorder) ----------

export function addPageToDocument(
  doc: AppDocumentV2,
  options: { title?: string; createId?: CreateId } = {},
): { document: AppDocumentV2; pageId: string } {
  const createId = options.createId ?? defaultCreateId;
  const title = options.title ?? `Halaman ${doc.pages.length + 1}`;
  const takenPaths = new Set(doc.pages.map((p) => p.path));
  let path = slugifyUniquePath(title, takenPaths);
  if (!path) path = slugifyUniquePath(`halaman-${doc.pages.length + 1}`, takenPaths);
  const page = createPage({ title, path }, createId);
  return { document: { ...doc, pages: [...doc.pages, page] }, pageId: page.id };
}

function slugifyUniquePath(base: string, taken: ReadonlySet<string>): string {
  const baseClean = base
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 34) || 'halaman';
  let candidate = baseClean;
  for (let i = 2; taken.has(candidate) && i < 500; i += 1) candidate = `${baseClean}-${i}`;
  return candidate;
}

export function duplicatePageInDocument(
  doc: AppDocumentV2,
  pageId: string,
  createId: CreateId = defaultCreateId,
): { document: AppDocumentV2; pageId: string } | null {
  const source = doc.pages.find((p) => p.id === pageId);
  if (!source) return null;
  const newId = createId();
  const taken = new Set(doc.pages.map((p) => p.path));
  const path = slugifyUniquePath(`${source.path || source.title || 'halaman'}-salinan`, taken);
  const clonedNodes = source.nodes.map((n) => regenerateSubtreeIds(n, createId));
  const copyPage: PageV2 = {
    ...source,
    id: newId,
    path,
    title: `${source.title} Salinan`.slice(0, 80),
    nodes: clonedNodes,
  };
  const index = doc.pages.findIndex((p) => p.id === pageId);
  const pages = [...doc.pages];
  pages.splice(index + 1, 0, copyPage);
  return { document: { ...doc, pages }, pageId: newId };
}

export function deletePageFromDocument(doc: AppDocumentV2, pageId: string): AppDocumentV2 {
  if (doc.pages.length <= 1) return doc;
  return { ...doc, pages: doc.pages.filter((p) => p.id !== pageId) };
}

export function countIncomingPageLinks(doc: AppDocumentV2, targetPageId: string): number {
  let count = 0;
  for (const page of doc.pages) {
    for (const node of collectAllNodes(page.nodes)) {
      if (node.type === 'link' && node.props.target.type === 'page' && node.props.target.pageId === targetPageId) count += 1;
      if (node.type === 'button' && node.props.action.kind === 'page' && node.props.action.pageId === targetPageId) count += 1;
      if (node.type === 'navMenu' && node.props.links) {
        for (const link of node.props.links) {
          if (link.target.type === 'page' && link.target.pageId === targetPageId) count += 1;
        }
      }
    }
  }
  return count;
}

function collectAllNodes(nodes: readonly CanvasNode[]): CanvasNode[] {
  const out: CanvasNode[] = [];
  for (const n of nodes) {
    out.push(n);
    if (n.children.length) out.push(...collectAllNodes(n.children));
  }
  return out;
}

export function updatePageSettingsCommand(
  doc: AppDocumentV2,
  pageId: string,
  patch: Partial<Pick<PageV2, 'title' | 'path' | 'width' | 'backgroundColor' | 'seoDescription'>>,
): AppDocumentV2 {
  return {
    ...doc,
    pages: doc.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)),
  };
}

export function reorderPageInDocument(
  doc: AppDocumentV2,
  pageId: string,
  direction: 'up' | 'down',
): AppDocumentV2 {
  const index = doc.pages.findIndex((p) => p.id === pageId);
  if (index < 0) return doc;
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= doc.pages.length) return doc;
  const pages = [...doc.pages];
  const [item] = pages.splice(index, 1);
  pages.splice(target, 0, item!);
  return { ...doc, pages };
}

export function updateDocumentThemeCommand(
  doc: AppDocumentV2,
  theme: AppDocumentV2['theme'],
): AppDocumentV2 {
  return { ...doc, theme };
}

export function updateThemeOverridesCommand(
  doc: AppDocumentV2,
  overrides: ThemeOverrides | undefined,
): AppDocumentV2 {
  return { ...doc, ...(overrides ? { themeOverrides: overrides } : { themeOverrides: undefined }) };
}

export function clearThemeOverrideKeysCommand(doc: AppDocumentV2): AppDocumentV2 {
  return { ...doc, themeOverrides: undefined };
}

// ---------- Collection helpers ----------

export function addCollectionCommand(
  doc: AppDocumentV2,
  name?: string,
  publicRead = false,
): { document: AppDocumentV2; collection: Collection } {
  const collection = createStarterCollection(doc.collections, name ?? `Koleksi ${doc.collections.length + 1}`, publicRead);
  if (doc.collections.length >= 30) return { document: doc, collection };
  return { document: { ...doc, collections: [...doc.collections, collection] }, collection };
}

export function addPublicSampleCollectionCommand(doc: AppDocumentV2): {
  document: AppDocumentV2;
  collection: Collection;
} {
  const collection = createPublicSampleCollectionData(doc.collections);
  return { document: { ...doc, collections: [...doc.collections, collection] }, collection };
}

export function addFieldToCollectionCommand(
  doc: AppDocumentV2,
  collectionKey: string,
  fieldType: FieldType,
  label?: string,
): { document: AppDocumentV2; fieldKey?: string } {
  const col = doc.collections.find((c) => c.key === collectionKey);
  if (!col || col.fields.length >= MAX_FIELDS_PER_COLLECTION_V2) return { document: doc };
  const field = makeCollectionField(fieldType, col.fields, label);
  return {
    document: {
      ...doc,
      collections: doc.collections.map((c) =>
        c.key === collectionKey ? { ...c, fields: [...c.fields, field] } : c,
      ),
    },
    fieldKey: field.key,
  };
}

export function updateCollectionCommand(
  doc: AppDocumentV2,
  collectionKey: string,
  patch: Partial<Pick<Collection, 'name' | 'publicRead'>>,
): AppDocumentV2 {
  return {
    ...doc,
    collections: doc.collections.map((c) => (c.key === collectionKey ? { ...c, ...patch } : c)),
  };
}

export function deleteCollectionCommand(doc: AppDocumentV2, collectionKey: string): AppDocumentV2 {
  return { ...doc, collections: doc.collections.filter((c) => c.key !== collectionKey) };
}

export function updateFieldCommand(
  doc: AppDocumentV2,
  collectionKey: string,
  fieldKey: string,
  patch: Partial<Omit<Field, 'key'>>,
): AppDocumentV2 {
  return {
    ...doc,
    collections: doc.collections.map((c) => {
      if (c.key !== collectionKey) return c;
      return {
        ...c,
        fields: c.fields.map((f) => {
          if (f.key !== fieldKey) return f;
          const next = { ...f, ...patch };
          if (next.type !== 'select') delete next.options;
          if (next.type === 'select' && !next.options) next.options = ['Opsi 1', 'Opsi 2'];
          return next;
        }),
      };
    }),
  };
}

export function deleteFieldCommand(doc: AppDocumentV2, collectionKey: string, fieldKey: string): AppDocumentV2 {
  return {
    ...doc,
    collections: doc.collections.map((c) =>
      c.key === collectionKey ? { ...c, fields: c.fields.filter((f) => f.key !== fieldKey) } : c,
    ),
  };
}

export function ensureCollectionBoundFieldsCommand(
  doc: AppDocumentV2,
  pageId: string,
  formNodeId: string,
  createId: CreateId = defaultCreateId,
): AppDocumentV2 {
  const page = pageOf(doc, pageId);
  if (!page) return doc;
  const loc = findNodeLocation(page.nodes, formNodeId);
  if (!loc || loc.node.type !== 'form') return doc;
  const formNode = loc.node;
  const collection = doc.collections.find((c) => c.key === formNode.props.collectionKey);
  if (!collection) return doc;
  const existingKeys = new Set<string>();
  const gather = (nodes: readonly CanvasNode[]): void => {
    for (const n of nodes) {
      if (isFormFieldNode(n)) existingKeys.add(n.props.fieldKey);
      if (n.children.length) gather(n.children);
    }
  };
  gather(loc.node.children);
  const missing = collection.fields
    .filter((f) => !existingKeys.has(f.key))
    .map((f) => createFieldNodeFromField(f, createId) as CanvasNode);
  if (missing.length === 0) return doc;
  return replacePage(doc, pageId, (p) => ({
    ...p,
    nodes: mapNodeById(p.nodes, formNodeId, (n) => ({ ...n, children: [...n.children, ...missing] })),
  }));
}

export { FORM_FIELD_NODE_TYPES, FIELD_TYPE_TO_FIELD_NODE, isFormFieldNodeType, findNodeById, isDescendantOf };
