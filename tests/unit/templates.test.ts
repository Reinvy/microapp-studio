import { describe, expect, it } from 'vitest';
import { BLOCK_TYPES, UUID_V4_PATTERN, validateDocument, validateForPublish } from '@/modules/apps/document';
import { validateFieldValues } from '@/modules/records/fields';
import {
  TEMPLATE_SLUGS,
  getTemplate,
  isTemplateSlug,
  templateCatalog,
} from '@/modules/templates/catalog';

const EXPECTED_SLUGS = [
  'intake-klien',
  'permintaan-booking',
  'formulir-pesanan',
  'survei-umpan-balik',
  'direktori-vendor',
  'kalender-acara',
];

describe('template catalog', () => {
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

  it('validates every template structurally and for publication', () => {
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
    }
  });

  it('uses only the seven block types and covers all seven across the catalog', () => {
    const seen = new Set<string>();
    for (const template of templateCatalog) {
      for (const page of template.document.pages) {
        expect(page.blocks.length).toBeLessThanOrEqual(40);
        for (const block of page.blocks) {
          expect(BLOCK_TYPES).toContain(block.type);
          expect(UUID_V4_PATTERN.test(block.id), `${template.slug}:${block.id}`).toBe(true);
          seen.add(block.type);
        }
      }
      for (const page of template.document.pages) {
        expect(UUID_V4_PATTERN.test(page.id), `${template.slug}:${page.id}`).toBe(true);
      }
    }
    expect([...seen].sort()).toEqual([...BLOCK_TYPES].sort());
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

  it('marks directory and calendar collections public with records blocks', () => {
    for (const slug of ['direktori-vendor', 'kalender-acara']) {
      const template = getTemplate(slug);
      expect(template).toBeDefined();
      if (!template) continue;
      const collection = template.document.collections[0];
      expect(collection?.publicRead).toBe(true);
      const recordsBlocks = template.document.pages.flatMap((page) =>
        page.blocks.filter((block) => block.type === 'records'),
      );
      expect(recordsBlocks.length).toBeGreaterThan(0);
      for (const block of recordsBlocks) {
        if (block.type === 'records') {
          expect(block.collectionKey).toBe(collection?.key);
          for (const column of block.columns) {
            expect(collection?.fields.some((field) => field.key === column)).toBe(true);
          }
        }
      }
      expect(template.demoRecords[collection?.key ?? '']?.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('provides forms for the four form templates with private collections', () => {
    for (const slug of ['intake-klien', 'permintaan-booking', 'formulir-pesanan', 'survei-umpan-balik']) {
      const template = getTemplate(slug);
      expect(template).toBeDefined();
      if (!template) continue;
      const collection = template.document.collections[0];
      expect(collection?.publicRead).toBe(false);
      const formBlocks = template.document.pages.flatMap((page) =>
        page.blocks.filter((block) => block.type === 'form'),
      );
      expect(formBlocks.length).toBeGreaterThan(0);
      for (const block of formBlocks) {
        if (block.type === 'form') {
          expect(block.collectionKey).toBe(collection?.key);
        }
      }
      expect(template.demoRecords[collection?.key ?? '']?.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('provides an interactive form or page link in every template', () => {
    for (const template of templateCatalog) {
      const allBlocks = template.document.pages.flatMap((page) => page.blocks);
      expect(
        allBlocks.some((block) => block.type === 'form' || block.type === 'link'),
        template.slug,
      ).toBe(true);
      for (const block of allBlocks) {
        if (block.type !== 'link') continue;
        if (block.target.type !== 'page') continue;
        const target = block.target;
        expect(
          template.document.pages.some((page) => page.id === target.pageId),
          template.slug,
        ).toBe(true);
      }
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
