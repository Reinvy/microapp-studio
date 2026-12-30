import { describe, expect, it } from 'vitest';
import { validateDocument, validateForPublish } from '@/modules/apps/document';
import type { AppDocumentV2 } from '@/modules/apps/document';
import { FIELD_NODE_TO_FIELD_TYPE } from '@/modules/apps/form-binding';
import type { CanvasNode, ComponentType } from '@/modules/apps/node-schema';
import {
  MAX_NODE_DEPTH,
  MAX_PAGES_V2,
} from '@/modules/apps/node-schema';
import {
  createEmptyDocumentV2,
  createFieldNodeFromField,
  createNode,
} from '@/modules/canvas/factories';
import {
  countIncomingPageLinks,
  deletePageFromDocument,
  duplicateComponentsCommand,
  duplicatePageInDocument,
  extractTopSelectedNodes,
  insertComponentAt,
  insertPresetAt,
  moveComponentsCommand,
  movePositionedComponentsCommand,
  pasteComponentsCommand,
  reorderPageInDocument,
  resetBreakpointOverrideCommand,
  setPositionModeCommand,
  toggleNodeFlagsCommand,
  updateDocumentThemeCommand,
  updateNodeFrameCommand,
  updateNodePropsCommand,
  updateNodeStyleCommand,
  updateThemeOverridesCommand,
  clearThemeOverrideKeysCommand,
} from '@/modules/canvas/commands';
import {
  findNodeById,
  findNodeLocation,
  insertNodesAt,
  isDescendantOf,
  measureMaxDepth,
  moveNodes,
  walkNodes,
} from '@/modules/canvas/tree';
import { resolveAppearanceAtBreakpoint } from '@/modules/canvas/style';

let idCounter = 1000;
function nextId(): string {
  idCounter += 1;
  return `00000000-0000-4000-8000-${idCounter.toString().padStart(12, '0')}`;
}

function createId(): string {
  return nextId();
}

function makeBaseDoc(): AppDocumentV2 {
  const base = createEmptyDocumentV2(createId);
  return {
    ...base,
    pages: base.pages.map((page, index) =>
      index === 0 ? { ...page, path: '' } : page,
    ),
  };
}

function firstPageId(doc: AppDocumentV2): string {
  const page = doc.pages.find((p) => p.path === '') ?? doc.pages[0];
  if (!page) throw new Error('expected page');
  return page.id;
}

function mustInsert(
  doc: AppDocumentV2,
  type: ComponentType,
  pageId: string,
  options: { targetParentId?: string | null; index?: number; slot?: string } = {},
): { doc: AppDocumentV2; id: string; collectionKey?: string } {
  const result = insertComponentAt(doc, {
    type,
    pageId,
    ...options,
    createId,
  });
  if (!result.ok) throw new Error(`insert ${type} failed: ${result.reason}`);
  return {
    doc: result.document,
    id: result.affectedIds[0]!,
    ...(result.collectionKey !== undefined ? { collectionKey: result.collectionKey } : {}),
  };
}

function findFieldNodes(nodes: readonly CanvasNode[]): CanvasNode[] {
  const out: CanvasNode[] = [];
  for (const node of nodes) {
    if (FIELD_NODE_TO_FIELD_TYPE[node.type as keyof typeof FIELD_NODE_TO_FIELD_TYPE]) out.push(node);
    out.push(...findFieldNodes(node.children));
  }
  return out;
}

describe('canvas commands & tree operations', () => {
  it('prevents moving a container into itself or its descendant and enforces max depth', () => {
    let doc = makeBaseDoc();
    const pageId = firstPageId(doc);
    const outerInsert = mustInsert(doc, 'stack', pageId, { targetParentId: null });
    doc = outerInsert.doc;
    const innerInsert = mustInsert(doc, 'stack', pageId, { targetParentId: outerInsert.id });
    doc = innerInsert.doc;
    const leafInsert = mustInsert(doc, 'text', pageId, { targetParentId: innerInsert.id });
    doc = leafInsert.doc;
    const outer = outerInsert.id;
    const inner = innerInsert.id;
    const leaf = leafInsert.id;

    const selfMove = moveComponentsCommand(doc, pageId, [outer], outer, 0);
    expect(selfMove.ok).toBe(false);
    if (!selfMove.ok) expect(selfMove.code).toBe('cycle');

    const descendantMove = moveComponentsCommand(doc, pageId, [outer], inner, 0);
    expect(descendantMove.ok).toBe(false);
    if (!descendantMove.ok) expect(descendantMove.code).toBe('cycle');

    const nodes = doc.pages.find((p) => p.id === pageId)!.nodes;
    expect(isDescendantOf(findNodeById(nodes, outer)!, leaf)).toBe(true);
    expect(moveNodes(nodes, [leaf], null, 0).ok).toBe(true);

    // Build a subtree at the depth boundary.
    let deep: CanvasNode = createNode('heading', {}, createId);
    for (let i = 0; i < MAX_NODE_DEPTH - 1; i += 1) {
      deep = createNode('stack', { children: [deep] }, createId);
    }
    const pageNodes = doc.pages.find((p) => p.id === pageId)!.nodes;
    const tooDeep = insertNodesAt(pageNodes, outer, [deep], 0);
    expect(tooDeep.ok).toBe(false);
    if (!tooDeep.ok) expect(tooDeep.reason).toBe('max_depth');
  });

  it('rejects inserting children into non-container components', () => {
    const heading = createNode('heading', {}, createId);
    const text = createNode('text', {}, createId);
    const result = insertNodesAt([heading], heading.id, [text], 0);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('not_container');
  });

  it('auto-wraps a field input dropped outside a form in a new form with a new collection field', () => {
    let doc = makeBaseDoc();
    expect(doc.collections).toHaveLength(0);
    const pageId = firstPageId(doc);

    const result = insertComponentAt(doc, {
      type: 'fieldEmail',
      pageId,
      targetParentId: null,
      createId,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    doc = result.document;
    expect(doc.collections).toHaveLength(1);
    const insertedForm = findNodeById(doc.pages[0]!.nodes, result.affectedIds[0]!);
    expect(insertedForm?.type).toBe('form');
    if (!insertedForm || insertedForm.type !== 'form') return;
    expect(insertedForm.props.collectionKey).toBe(doc.collections[0]!.key);
    const bound = findFieldNodes(insertedForm.children);
    expect(bound).toHaveLength(1);
    expect(bound[0]!.type).toBe('fieldEmail');
    expect(doc.collections[0]!.fields.some((f) => f.key === (bound[0] as Extract<CanvasNode, { type: 'fieldEmail' }>).props.fieldKey)).toBe(true);
    expect(validateDocument(doc).ok).toBe(true);
  });

  it('binds an unbound compatible field inside an existing form and creates one when all compatible fields are bound', () => {
    let doc = makeBaseDoc();
    const pageId = firstPageId(doc);
    // Starter form collection has text, email, longText. Add a second text field for testing binding choice.
    doc = {
      ...doc,
      collections: [
        {
          key: 'kontak',
          name: 'Kontak',
          publicRead: false,
          fields: [
            { key: 'nama', label: 'Nama', type: 'text', required: true },
            { key: 'alamat', label: 'Alamat', type: 'text', required: false },
          ],
        },
      ],
    };
    const formResult = insertComponentAt(doc, {
      type: 'form',
      pageId,
      collectionKey: 'kontak',
      targetParentId: null,
      createId,
    });
    expect(formResult.ok).toBe(true);
    if (!formResult.ok) return;
    doc = formResult.document;
    const formId = formResult.affectedIds[0]!;
    const formNode = findNodeById(doc.pages[0]!.nodes, formId);
    expect(formNode?.children.length).toBe(2); // Both text fields populated by default.

    // Remove the second input so "alamat" becomes an unbound compatible field.
    const secondFieldId = formNode!.children[1]!.id;
    doc = {
      ...doc,
      pages: doc.pages.map((p) =>
        p.id === pageId
          ? {
              ...p,
              nodes: p.nodes.map((n) =>
                n.id === formId ? { ...n, children: n.children.filter((c) => c.id !== secondFieldId) } : n,
              ),
            }
          : p,
      ),
    };

    const firstInsert = insertComponentAt(doc, {
      type: 'fieldText',
      pageId,
      targetParentId: formId,
      createId,
    });
    expect(firstInsert.ok).toBe(true);
    if (!firstInsert.ok) return;
    doc = firstInsert.document;
    const loc1 = findNodeLocation(doc.pages[0]!.nodes, firstInsert.affectedIds[0]!)!;
    expect(loc1.parent?.id).toBe(formId);
    expect(loc1.node.type).toBe('fieldText');
    if (loc1.node.type === 'fieldText') expect(loc1.node.props.fieldKey).toBe('alamat');

    // Both text fields are now bound: inserting another text input creates a brand new field in collection.
    const fieldCountBefore = doc.collections.find((c) => c.key === 'kontak')!.fields.length;
    const secondInsert = insertComponentAt(doc, {
      type: 'fieldText',
      pageId,
      targetParentId: formId,
      createId,
    });
    expect(secondInsert.ok).toBe(true);
    if (!secondInsert.ok) return;
    const fieldsAfter = secondInsert.document.collections.find((c) => c.key === 'kontak')!.fields;
    expect(fieldsAfter.length).toBe(fieldCountBefore + 1);
  });

  it('creates a starter collection with bound inputs when inserting form without collections', () => {
    const doc = makeBaseDoc();
    const pageId = firstPageId(doc);
    const result = insertComponentAt(doc, { type: 'form', pageId, targetParentId: null, createId });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.collections.length).toBe(1);
    expect(result.collectionKey).toBe(result.document.collections[0]!.key);
    const form = findNodeById(result.document.pages[0]!.nodes, result.affectedIds[0]!);
    expect(form?.type).toBe('form');
    expect(form?.children.length).toBe(result.document.collections[0]!.fields.length);
    expect(validateDocument(result.document).ok).toBe(true);
  });

  it('inserts every preset pattern cleanly and passes draft schema validation', () => {
    const presets = ['hero', 'features3', 'ctaBanner', 'contactForm', 'statsStrip', 'faq', 'footer'] as const;
    for (const preset of presets) {
      const doc = makeBaseDoc();
      const result = insertPresetAt(doc, preset, { pageId: firstPageId(doc) }, createId);
      expect(result.ok, preset).toBe(true);
      if (result.ok) {
        const parsed = validateDocument(result.document);
        expect(parsed.ok, preset).toBe(true);
      }
    }
  });

  it('duplicates nested subtrees with completely fresh IDs and pastes clipboard selections cleanly', () => {
    let doc = makeBaseDoc();
    const pageId = firstPageId(doc);
    const stackInsert = mustInsert(doc, 'stack', pageId, { targetParentId: null });
    doc = stackInsert.doc;
    const stackId = stackInsert.id;
    doc = mustInsert(doc, 'heading', pageId, { targetParentId: stackId }).doc;
    doc = mustInsert(doc, 'button', pageId, { targetParentId: stackId }).doc;
    const textInsert = mustInsert(doc, 'text', pageId, { targetParentId: stackId });
    doc = textInsert.doc;
    const childText = textInsert.id;

    const allIdsBefore = new Set<string>();
    walkNodes(doc.pages[0]!.nodes, (n) => allIdsBefore.add(n.id));

    const dup = duplicateComponentsCommand(doc, pageId, [stackId], createId);
    expect(dup.newIds).toEqual([expect.any(String)]);
    expect(dup.newIds[0]).not.toBe(stackId);
    const cloned = findNodeById(dup.document.pages[0]!.nodes, dup.newIds[0]!)!;
    expect(cloned.children).toHaveLength(3);
    const clonedIds: string[] = [];
    walkNodes([cloned], (n) => clonedIds.push(n.id));
    for (const id of clonedIds) expect(allIdsBefore.has(id)).toBe(false);
    expect(new Set(clonedIds).size).toBe(clonedIds.length);

    // Top-only extraction when both parent and child are selected.
    const extracted = extractTopSelectedNodes(dup.document.pages[0]!.nodes, [stackId, childText]);
    expect(extracted).toHaveLength(1);
    expect(extracted[0]!.id).toBe(stackId);

    const pasted = pasteComponentsCommand(dup.document, pageId, extracted, { targetParentId: null, createId });
    expect(pasted.ok).toBe(true);
    if (!pasted.ok) return;
    expect(pasted.affectedIds).toHaveLength(1);
    expect(pasted.affectedIds[0]).not.toBe(stackId);
    expect(validateDocument(pasted.document).ok).toBe(true);
  });

  it('validates tabs child slots and keeps tab slot bindings valid after moves', () => {
    let doc = makeBaseDoc();
    const pageId = firstPageId(doc);
    const tabsResult = insertComponentAt(doc, { type: 'tabs', pageId, targetParentId: null, createId });
    expect(tabsResult.ok).toBe(true);
    if (!tabsResult.ok) return;
    doc = tabsResult.document;
    const tabsId = tabsResult.affectedIds[0]!;
    const tabsNode = findNodeById(doc.pages[0]!.nodes, tabsId);
    expect(tabsNode?.type).toBe('tabs');
    if (!tabsNode || tabsNode.type !== 'tabs') return;
    expect(tabsNode.children.every((c) => c.slot === 'tab-1' || c.slot === 'tab-2')).toBe(true);

    const inserted = insertComponentAt(doc, {
      type: 'badge',
      pageId,
      targetParentId: tabsId,
      slot: 'tab-2',
      createId,
    });
    expect(inserted.ok).toBe(true);
    if (!inserted.ok) return;
    doc = inserted.document;
    expect(validateDocument(doc).ok).toBe(true);

    // Invalid slot reference on direct child of tabs must fail draft validation.
    const broken: AppDocumentV2 = {
      ...doc,
      pages: doc.pages.map((p) =>
        p.id === pageId
          ? {
              ...p,
              nodes: p.nodes.map((n) =>
                n.id === tabsId
                  ? { ...n, children: n.children.map((c) => ({ ...c, slot: 'slot-tidak-ada' })) }
                  : n,
              ),
            }
          : p,
      ),
    };
    const validation = validateDocument(broken);
    expect(validation.ok).toBe(false);
  });

  it('enforces publish validation rules for bindings, links, images, and publicRead while ignoring hidden nodes', () => {
    const base = makeBaseDoc();
    const pageId = firstPageId(base);

    // Empty text is allowed in draft, blocked on publish.
    let doc: AppDocumentV2 = base;
    const headingIns = insertComponentAt(base, { type: 'heading', pageId, targetParentId: null, createId });
    expect(headingIns.ok).toBe(true);
    if (!headingIns.ok) return;
    doc = headingIns.document;
    const emptyHeadingId = headingIns.affectedIds[0]!;
    doc = updateNodePropsCommand(doc, pageId, [emptyHeadingId], { text: '' });
    expect(validateDocument(doc).ok).toBe(true);
    expect(validateForPublish(doc).ok).toBe(false);

    // Hiding the invalid node removes it from publish issues.
    const hiddenDoc: AppDocumentV2 = {
      ...doc,
      pages: doc.pages.map((p) => ({
        ...p,
        nodes: p.nodes.map(function mark(n): CanvasNode {
          return n.id === emptyHeadingId ? { ...n, hidden: true } : { ...n, children: n.children.map(mark) };
        }),
      })),
    };
    const publishHidden = validateForPublish(hiddenDoc);
    expect(publishHidden.ok).toBe(true);

    // Standalone field input outside form.
    const standaloneField = createFieldNodeFromField(
      { key: 'nama', label: 'Nama', type: 'text', required: true },
      createId,
    );
    const standaloneDoc: AppDocumentV2 = {
      ...base,
      collections: [{ key: 'kol', name: 'Kol', publicRead: false, fields: [{ key: 'nama', label: 'Nama', type: 'text', required: true }] }],
      pages: [{ ...base.pages[0]!, nodes: [standaloneField as CanvasNode] }],
    };
    expect(validateDocument(standaloneDoc).ok).toBe(true);
    const standalonePub = validateForPublish(standaloneDoc);
    expect(standalonePub.ok).toBe(false);
    if (!standalonePub.ok) expect(standalonePub.issues.some((i) => i.code === 'standalone_field')).toBe(true);

    // Form with duplicate bindings and mismatched field types.
    const textFieldA = createFieldNodeFromField(
      { key: 'nama', label: 'Nama', type: 'text', required: true },
      createId,
    );
    const textFieldB = createFieldNodeFromField(
      { key: 'nama', label: 'Nama', type: 'text', required: true },
      createId,
    );
    const emailNodeWrong: CanvasNode = {
      ...createNode('fieldEmail', { props: { fieldKey: 'nama' } }, createId),
      type: 'fieldEmail',
    };
    const form = createNode(
      'form',
      {
        props: { collectionKey: 'kol', submitLabel: 'Kirim', successTitle: 'Sukses', successText: 'Masuk' },
        children: [textFieldA as CanvasNode, textFieldB as CanvasNode, emailNodeWrong],
      },
      createId,
    );
    const badFormDoc: AppDocumentV2 = {
      ...standaloneDoc,
      pages: [{ ...standaloneDoc.pages[0]!, nodes: [form] }],
    };
    expect(validateDocument(badFormDoc).ok).toBe(true);
    const badFormPub = validateForPublish(badFormDoc);
    expect(badFormPub.ok).toBe(false);
    if (!badFormPub.ok) {
      const codes = badFormPub.issues.map((i) => i.code);
      expect(codes).toContain('duplicate_field_binding');
      expect(codes).toContain('field_type_mismatch');
    }

    // Records and stat on private collections are blocked; making public and fixing columns resolves them.
    let dataDoc = makeBaseDoc();
    dataDoc = {
      ...dataDoc,
      collections: [
        { key: 'direktori', name: 'Direktori', publicRead: false, fields: [{ key: 'judul', label: 'Judul', type: 'text', required: true }] },
      ],
    };
    dataDoc = mustInsert(dataDoc, 'records', firstPageId(dataDoc)).doc;
    dataDoc = {
      ...dataDoc,
      collections: [
        { ...dataDoc.collections[0]!, publicRead: false },
      ],
      pages: [
        {
          ...dataDoc.pages[0]!,
          nodes: dataDoc.pages[0]!.nodes.map((n): CanvasNode =>
            n.type === 'records'
              ? { ...n, props: { ...n.props, collectionKey: 'direktori', columns: ['judul'] } }
              : n,
          ),
        },
      ],
    };
    expect(validateForPublish(dataDoc).ok).toBe(false);
    const publicDoc: AppDocumentV2 = {
      ...dataDoc,
      collections: dataDoc.collections.map((c) => ({ ...c, publicRead: true })),
    };
    expect(validateForPublish(publicDoc).ok).toBe(true);

    // Broken URL link blocked on publish.
    const linkIns = mustInsert(publicDoc, 'link', firstPageId(publicDoc));
    const linkDoc = linkIns.doc;
    const linkId = linkIns.id;
    const brokenLinkDoc = updateNodePropsCommand(linkDoc, pageId, [linkId], {
      target: { type: 'url', url: 'javascript:alert(1)' },
    });
    expect(validateDocument(brokenLinkDoc).ok).toBe(true);
    expect(validateForPublish(brokenLinkDoc).ok).toBe(false);
  });

  it('allows a complete, valid published composition and tracks node paths in issues', () => {
    let doc = makeBaseDoc();
    const homeId = firstPageId(doc);
    const hero = insertPresetAt(doc, 'hero', { pageId: homeId }, createId);
    expect(hero.ok).toBe(true);
    if (!hero.ok) return;
    doc = hero.document;
    const contact = insertPresetAt(doc, 'contactForm', { pageId: homeId }, createId);
    expect(contact.ok).toBe(true);
    if (!contact.ok) return;
    doc = contact.document;

    // Remove starter heading so hero H1 is the sole H1 and give every link/button valid target.
    const result = validateForPublish(doc);
    if (!result.ok) {
      throw new Error(`expected publishable doc, issues: ${JSON.stringify(result.issues)}`);
    }

    // A broken link issue carries pageId and nodeId/blockId for Inspector deep-linking.
    const link = createNode('link', { props: { target: { type: 'page', pageId: 'missing-page' } } }, createId);
    doc = {
      ...doc,
      pages: doc.pages.map((p) => (p.id === homeId ? { ...p, nodes: [link, ...p.nodes] } : p)),
    };
    const broken = validateForPublish(doc);
    expect(broken.ok).toBe(false);
    if (!broken.ok) {
      const issue = broken.issues.find((i) => i.code === 'missing_link_target');
      expect(issue?.pageId).toBe(homeId);
      expect(issue?.nodeId).toBe(link.id);
    }
  });

  it('reorders pages without rewriting public paths and keeps home path empty at any index', () => {
    let doc = makeBaseDoc();
    const homeId = firstPageId(doc);
    const p2 = '22222222-2222-4222-8222-222222222222';
    const p3 = '33333333-3333-4333-8333-333333333333';
    doc = {
      ...doc,
      pages: [
        ...doc.pages,
        { ...doc.pages[0]!, id: p2, path: 'layanan', title: 'Layanan', nodes: [] },
        { ...doc.pages[0]!, id: p3, path: 'kontak', title: 'Kontak', nodes: [] },
      ],
    };
    const beforePaths = doc.pages.map((p) => p.path);

    doc = reorderPageInDocument(doc, homeId, 'down');
    expect(doc.pages[0]!.id).toBe(p2);
    expect(doc.pages[1]!.path).toBe('');
    doc = reorderPageInDocument(doc, p3, 'up');
    expect(doc.pages.map((p) => p.id)).toEqual([p2, p3, homeId]);
    expect([...doc.pages.map((p) => p.path)].sort()).toEqual([...beforePaths].sort());
    expect(doc.pages.filter((p) => p.path === '')).toHaveLength(1);
    expect(validateDocument(doc).ok).toBe(true);
    expect(MAX_PAGES_V2).toBe(30);

    // Incoming link count warns before page deletion, and last remaining page cannot be deleted.
    const link = createNode('link', { props: { target: { type: 'page', pageId: p2 } } }, createId);
    doc = { ...doc, pages: doc.pages.map((p) => (p.id === homeId ? { ...p, nodes: [link] } : p)) };
    expect(countIncomingPageLinks(doc, p2)).toBe(1);
    const afterDelete = deletePageFromDocument(doc, p2);
    expect(afterDelete.pages.some((p) => p.id === p2)).toBe(false);
    expect(validateForPublish(afterDelete).ok).toBe(false);

    const dup = duplicatePageInDocument(afterDelete, p3, createId);
    expect(dup).not.toBeNull();
    if (!dup) return;
    expect(dup.pageId).not.toBe(p3);
    expect(validateDocument(dup.document).ok).toBe(true);

    const single = afterDelete.pages[0]!;
    expect(deletePageFromDocument({ ...afterDelete, pages: [single] }, single.id).pages).toHaveLength(1);
    expect(MAX_NODE_DEPTH).toBe(10);
    expect(measureMaxDepth(dup.document.pages.flatMap((p) => p.nodes))).toBeLessThanOrEqual(MAX_NODE_DEPTH);
  });

  it('merges responsive overrides cumulatively and resets per-breakpoint overrides cleanly', () => {
    let doc = makeBaseDoc();
    const pageId = firstPageId(doc);
    const stackIns = mustInsert(doc, 'stack', pageId, { targetParentId: null });
    doc = stackIns.doc;
    const stack = stackIns;
    doc = updateNodeStyleCommand(doc, pageId, [stack.id], { color: '#111111', paddingTop: 10 }, 'mobile');
    doc = updateNodeStyleCommand(doc, pageId, [stack.id], { color: '#222222' }, 'tablet');
    doc = updateNodeStyleCommand(doc, pageId, [stack.id], { paddingTop: 30 }, 'desktop');

    const node = findNodeById(doc.pages[0]!.nodes, stack.id)!;
    expect(resolveAppearanceAtBreakpoint(node, 'mobile').style).toMatchObject({ color: '#111111', paddingTop: 10 });
    expect(resolveAppearanceAtBreakpoint(node, 'tablet').style).toMatchObject({ color: '#222222', paddingTop: 10 });
    expect(resolveAppearanceAtBreakpoint(node, 'desktop').style).toMatchObject({ color: '#222222', paddingTop: 30 });

    doc = resetBreakpointOverrideCommand(doc, pageId, [stack.id], 'tablet');
    const resetNode = findNodeById(doc.pages[0]!.nodes, stack.id)!;
    expect(resetNode.responsive?.tablet).toBeUndefined();
    expect(resolveAppearanceAtBreakpoint(resetNode, 'desktop').style).toMatchObject({ color: '#111111', paddingTop: 30 });
  });

  it('moves free-positioned nodes on pointer drag with snapping, breakpoint overrides, and lock/flow guards', () => {
    let doc = makeBaseDoc();
    const pageId = firstPageId(doc);
    const h1 = mustInsert(doc, 'heading', pageId, { targetParentId: null });
    doc = h1.doc;
    const h2 = mustInsert(doc, 'heading', pageId, { targetParentId: null });
    doc = h2.doc;
    const flow = mustInsert(doc, 'text', pageId, { targetParentId: null });
    doc = flow.doc;

    doc = setPositionModeCommand(doc, pageId, [h1.id, h2.id], true, {
      [h1.id]: { x: 12, y: 20, width: 200 },
      [h2.id]: { x: 100, y: 100, width: 200 },
    });
    const pageBefore = doc.pages.find((p) => p.id === pageId)!;
    expect(findNodeById(pageBefore.nodes, flow.id)?.frame?.positioned).toBeFalsy();

    // Snap to an 8px grid: 12+10=22 -> 24, 20+9=29 -> 32.
    doc = movePositionedComponentsCommand(doc, pageId, [h1.id, flow.id], 10, 9, { snapSize: 8 });
    const moved = findNodeById(doc.pages.find((p) => p.id === pageId)!.nodes, h1.id)!;
    expect(moved.frame).toMatchObject({ positioned: true, x: 24, y: 32 });
    const flowAfter = findNodeById(doc.pages.find((p) => p.id === pageId)!.nodes, flow.id)!;
    expect(flowAfter.frame?.positioned).toBeFalsy();

    // Locked positioned nodes never move.
    doc = toggleNodeFlagsCommand(doc, pageId, [h2.id], 'locked');
    const beforeLockedMove = doc;
    const afterLockedMove = movePositionedComponentsCommand(doc, pageId, [h2.id], 16, 16);
    expect(afterLockedMove).toBe(beforeLockedMove);

    // Tablet override coordinates are moved on the tablet breakpoint without touching the base frame.
    doc = updateNodeFrameCommand(doc, pageId, [h1.id], { x: 40, y: 48 }, 'tablet');
    doc = movePositionedComponentsCommand(doc, pageId, [h1.id], 5, 5, {
      breakpoint: 'tablet',
      snapSize: 8,
    });
    const responsiveNode = findNodeById(doc.pages.find((p) => p.id === pageId)!.nodes, h1.id)!;
    expect(resolveAppearanceAtBreakpoint(responsiveNode, 'mobile').frame).toMatchObject({
      x: 24,
      y: 32,
    });
    expect(resolveAppearanceAtBreakpoint(responsiveNode, 'tablet').frame).toMatchObject({
      x: 48,
      y: 56,
    });

    // Zero delta is a no-op identity.
    expect(movePositionedComponentsCommand(doc, pageId, [h1.id], 0, 0)).toBe(doc);
  });

  it('round-trips theme presets and brand theme overrides through draft schema', () => {
    let doc = makeBaseDoc();
    doc = updateDocumentThemeCommand(doc, 'paper');
    doc = updateThemeOverridesCommand(doc, {
      primary: '#1E6B4B',
      onPrimary: '#FFFFFF',
      bg: '#FAF8F4',
      surface: '#FFFFFF',
      text: '#17201C',
      muted: '#4F5D56',
      radiusScale: 'rounded',
      fontPairing: 'editorial',
    });
    const parsed = validateDocument(doc);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.document.theme).toBe('paper');
      expect(parsed.document.themeOverrides?.primary).toBe('#1E6B4B');
      expect(parsed.document.themeOverrides?.radiusScale).toBe('rounded');
    }
    const cleared = clearThemeOverrideKeysCommand(doc);
    expect(cleared.themeOverrides).toBeUndefined();
    expect(cleared.theme).toBe('paper');
    expect(findNodeLocation(doc.pages[0]!.nodes, 'nonexistent')).toBeNull();
  });

  it('prevents nesting forms via paste, move of form-containing subtrees, and contactForm preset', () => {
    let doc = makeBaseDoc();
    const pageId = firstPageId(doc);
    const outerForm = mustInsert(doc, 'form', pageId);
    doc = outerForm.doc;

    const stackWithForm = mustInsert(doc, 'stack', pageId);
    doc = stackWithForm.doc;
    const innerForm = mustInsert(doc, 'form', pageId, { targetParentId: stackWithForm.id });
    doc = innerForm.doc;

    const formNode = findNodeById(doc.pages[0]!.nodes, outerForm.id)!;
    const stackNode = findNodeById(doc.pages[0]!.nodes, stackWithForm.id)!;

    // Pasting a form or container with a form directly into another form is rejected.
    const pasteDirect = pasteComponentsCommand(doc, pageId, [formNode], {
      targetParentId: outerForm.id,
      createId,
    });
    expect(pasteDirect.ok).toBe(false);

    const pasteContainer = pasteComponentsCommand(doc, pageId, [stackNode], {
      targetParentId: outerForm.id,
      createId,
    });
    expect(pasteContainer.ok).toBe(false);

    // Moving a container that contains a form into another form is rejected.
    const moveContainer = moveComponentsCommand(doc, pageId, [stackWithForm.id], outerForm.id, 0);
    expect(moveContainer.ok).toBe(false);

    // Inserting the contactForm preset inside an existing form is rejected cleanly.
    const presetInsideForm = insertPresetAt(doc, 'contactForm', {
      pageId,
      targetParentId: outerForm.id,
    }, createId);
    expect(presetInsideForm.ok).toBe(false);
  });
});
