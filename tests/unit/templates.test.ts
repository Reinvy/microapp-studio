import { describe, expect, it } from 'vitest';
import {
  BLOCK_TYPES,
  UUID_V4_PATTERN,
  validateDocument,
  validateForPublish,
  type AppDocumentV2,
} from '@/modules/apps/document';
import { isFormFieldNode } from '@/modules/apps/form-binding';
import { walkNodes } from '@/modules/canvas/tree';
import { validateFieldValues } from '@/modules/records/fields';
import {
  TEMPLATE_SLUGS,
  getTemplate,
  isTemplateSlug,
  templateCatalog,
  type TemplateDefinition,
} from '@/modules/templates/catalog';

const EXPECTED_SLUGS = [
  'intake-klien',
  'permintaan-booking',
  'formulir-pesanan',
  'survei-umpan-balik',
  'direktori-vendor',
  'kalender-acara',
];

function migrate(template: TemplateDefinition): AppDocumentV2 {
  const parsed = validateDocument(structuredClone(template.document));
  if (!parsed.ok) {
    throw new Error(`Template ${template.slug} failed migration: ${parsed.issues[0]?.message}`);
  }
  return parsed.document;
}

describe('template catalog v5', () => {
  it('exposes exactly the six required slugs and metadata', () => {
    expect(TEMPLATE_SLUGS).toEqual(EXPECTED_SLUGS);
    expect(templateCatalog).toHaveLength(6);
    expect(templateCatalog.map((template) => template.slug)).toEqual(EXPECTED_SLUGS);
    const names = new Set(templateCatalog.map((template) => template.name));
    expect(names.size).toBe(6);
    for (const template of templateCatalog) {
      expect(template.name.length).toBeGreaterThan(0);
      expect(template.description.length).toBeGreaterThan(20);
      expect(template.category.length).toBeGreaterThan(0);
      expect(isTemplateSlug(template.slug)).toBe(true);
      expect(getTemplate(template.slug)).toBe(template);
    }
    expect(getTemplate('tidak-ada')).toBeUndefined();
    expect(isTemplateSlug('tidak-ada')).toBe(false);
  });

  it('validates every template structurally and for publication, and migrates cleanly to V2', () => {
    for (const template of templateCatalog) {
      const structural = validateDocument(template.document);
      expect(structural.ok, `${template.slug} structural`).toBe(true);
      const publish = validateForPublish(template.document);
      expect(publish.ok, `${template.slug} publish`).toBe(true);
      expect(template.document.pages.length).toBeGreaterThanOrEqual(1);
      expect(template.document.pages.length).toBeLessThanOrEqual(2);
      expect(template.document.collections).toHaveLength(1);
      expect(template.document.pages[0]?.path).toBe('');
      const paths = template.document.pages.map((page) => page.path);
      expect(new Set(paths).size).toBe(paths.length);

      const migrated = migrate(template);
      expect(migrated.schemaVersion, `${template.slug} schemaVersion`).toBe(2);
      expect(migrated.theme, `${template.slug} theme preserved`).toBe(template.document.theme);
      expect(migrated.pages).toHaveLength(template.document.pages.length);
      for (const [index, v1Page] of template.document.pages.entries()) {
        const v2Page = migrated.pages[index];
        expect(v2Page?.id, `${template.slug} page id preserved`).toBe(v1Page.id);
        expect(v2Page?.path).toBe(v1Page.path);
        expect(v2Page?.title).toBe(v1Page.title);
      }
      // Publishing the migrated V2 document is also valid.
      expect(validateForPublish(migrated).ok, `${template.slug} migrated publish`).toBe(true);
    }
  });

  it('migrates every V1 block into a V2 node tree while preserving block ids and form field bindings', () => {
    const seenV1Types = new Set<string>();
    for (const template of templateCatalog) {
      const migrated = migrate(template);
      const allV2NodeIds = new Set<string>();
      walkNodes(
        migrated.pages.flatMap((page) => page.nodes),
        (node) => allV2NodeIds.add(node.id),
      );

      for (const [pageIndex, page] of template.document.pages.entries()) {
        expect(page.blocks.length).toBeLessThanOrEqual(40);
        for (const block of page.blocks) {
          expect(BLOCK_TYPES).toContain(block.type);
          seenV1Types.add(block.type);
          expect(UUID_V4_PATTERN.test(block.id), `${template.slug}:${block.id}`).toBe(true);
          expect(allV2NodeIds.has(block.id), `${template.slug}: block ${block.id} mapped to node`).toBe(true);
        }
        const v2Page = migrated.pages[pageIndex];
        expect(v2Page).toBeDefined();
        // Each page's title becomes an H1 heading node in the canvas tree.
        const headings: string[] = [];
        if (v2Page) {
          walkNodes(v2Page.nodes, (node) => {
            if (node.type === 'heading' && node.props.level === 1) headings.push(node.props.text);
          });
        }
        expect(headings).toContain(page.title);
      }

      // V1 form blocks become V2 form containers whose children bind every collection field in order.
      const collection = template.document.collections[0];
      expect(collection).toBeDefined();
      if (!collection) continue;
      for (const page of template.document.pages) {
        const v1FormIds = page.blocks.filter((block) => block.type === 'form').map((block) => block.id);
        if (v1FormIds.length === 0) continue;
        const v2Page = migrated.pages.find((candidate) => candidate.id === page.id);
        if (!v2Page) continue;
        walkNodes(v2Page.nodes, (node) => {
          if (node.type !== 'form' || !v1FormIds.includes(node.id)) return;
          expect(node.props.collectionKey).toBe(collection.key);
          const boundKeys: string[] = [];
          walkNodes(node.children, (child) => {
            if (isFormFieldNode(child)) boundKeys.push(child.props.fieldKey);
          });
          expect(boundKeys).toEqual(collection.fields.map((field) => field.key));
        });
      }
    }
    // Across the catalog the original V1 blocks still cover all seven legacy types.
    expect([...seenV1Types].sort()).toEqual([...BLOCK_TYPES].sort());
  });

  it('uses deterministic UUIDv4 IDs that are unique across the catalog', () => {
    expect(templateCatalog[0]?.document.pages[0]?.id).toBe(
      '10000000-0000-4000-8000-000000000001',
    );
    const ids: string[] = [];
    for (const template of templateCatalog) {
      for (const collection of template.document.collections) {
        for (const field of collection.fields) {
          expect(field.key).toMatch(/^[a-z][a-z0-9_]{0,31}$/);
        }
      }
      for (const page of template.document.pages) {
        ids.push(page.id);
        for (const block of page.blocks) ids.push(block.id);
      }
      for (const rows of Object.values(template.demoRecords)) {
        for (const row of rows) {
          ids.push(row.id);
          expect(UUID_V4_PATTERN.test(row.id), row.id).toBe(true);
          expect(Number.isNaN(Date.parse(row.createdAt))).toBe(false);
        }
      }
    }
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(UUID_V4_PATTERN.test(id), id).toBe(true);
    }
  });

  it('marks directory and calendar collections public with valid records components after migration', () => {
    for (const slug of ['direktori-vendor', 'kalender-acara']) {
      const template = getTemplate(slug);
      expect(template).toBeDefined();
      if (!template) continue;
      const collection = template.document.collections[0];
      expect(collection?.publicRead).toBe(true);
      const migrated = migrate(template);
      const recordsNodes: Array<Extract<AppDocumentV2['pages'][number]['nodes'][number], { type: 'records' }>> = [];
      for (const page of migrated.pages) {
        walkNodes(page.nodes, (node) => {
          if (node.type === 'records') recordsNodes.push(node);
        });
      }
      expect(recordsNodes.length).toBeGreaterThan(0);
      for (const node of recordsNodes) {
        expect(node.props.collectionKey).toBe(collection?.key);
        expect(node.props.columns.length).toBeGreaterThan(0);
        for (const column of node.props.columns) {
          expect(collection?.fields.some((field) => field.key === column)).toBe(true);
        }
      }
      expect(template.demoRecords[collection?.key ?? '']?.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('provides forms for the four form templates with private collections and inputs', () => {
    for (const slug of ['intake-klien', 'permintaan-booking', 'formulir-pesanan', 'survei-umpan-balik']) {
      const template = getTemplate(slug);
      expect(template).toBeDefined();
      if (!template) continue;
      const collection = template.document.collections[0];
      expect(collection?.publicRead).toBe(false);
      const migrated = migrate(template);
      let formCount = 0;
      for (const page of migrated.pages) {
        walkNodes(page.nodes, (node) => {
          if (node.type === 'form') {
            formCount += 1;
            expect(node.props.collectionKey).toBe(collection?.key);
          }
        });
      }
      expect(formCount).toBeGreaterThan(0);
      expect(template.demoRecords[collection?.key ?? '']?.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('provides an interactive form or page link with valid targets in every template', () => {
    for (const template of templateCatalog) {
      const migrated = migrate(template);
      let interactive = 0;
      for (const page of migrated.pages) {
        walkNodes(page.nodes, (node) => {
          if (node.type === 'form') interactive += 1;
          if (node.type === 'link') {
            interactive += 1;
            const target = node.props.target;
            if (target.type === 'page') {
              expect(
                migrated.pages.some((candidate) => candidate.id === target.pageId),
                template.slug,
              ).toBe(true);
            }
          }
        });
      }
      // Also count V1 links in case migration maps them to link nodes (covered above).
      const v1Interactive = template.document.pages.some((page) =>
        page.blocks.some((block) => block.type === 'form' || block.type === 'link'),
      );
      expect(interactive > 0 || v1Interactive, template.slug).toBe(true);
    }
  });

  it('contains realistic Indonesian sample content and valid demo records', () => {
    expect(templateCatalog[0]?.document.pages[0]?.title).toBe('Intake Klien');
    expect(templateCatalog[0]?.description).toContain('calon klien');
    expect(templateCatalog[5]?.document.pages[0]?.title).toBe('Kalender Acara');

    for (const template of templateCatalog) {
      const collection = template.document.collections[0];
      expect(collection).toBeDefined();
      if (!collection) continue;
      const rows = template.demoRecords[collection.key] ?? [];
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(
          Object.keys(row.data).every((key) => collection.fields.some((field) => field.key === key)),
          `${template.slug}:${row.id} fields`,
        ).toBe(true);
        const validation = validateFieldValues(collection.fields, row.data);
        expect(validation.ok, `${template.slug}:${row.id}`).toBe(true);
      }
    }
  });
});
