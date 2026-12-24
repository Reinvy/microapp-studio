import { z } from 'zod';
import { copy } from '@/lib/copy';
import {
  KEY_PATTERN,
  PAGE_PATH_PATTERN,
  UUID_V4_PATTERN,
  MAX_COMPONENTS_PER_PAGE,
  MAX_COLLECTIONS_V2,
  MAX_DOCUMENT_BYTES_V2,
  MAX_FIELDS_PER_COLLECTION_V2,
  MAX_NODE_DEPTH,
  MAX_PAGES_V2,
  MAX_TOTAL_NODES,
  canvasNodeSchema,
  colorValueSchema,
  hexColorSchema,
  isContainerComponentType,
} from './node-schema';
import type { CanvasNode, ComponentType } from './node-schema';
import { measureMaxDepth, countNodes, walkNodes } from '@/modules/canvas/tree';
import { isCuratedIconName } from '@/modules/canvas/icon-names';
import { isFormFieldNode, resolveFormFields } from './form-binding';
import { migrateV1toV2 } from './migrate';

export { KEY_PATTERN, PAGE_PATH_PATTERN, UUID_V4_PATTERN };

export const MAX_DOCUMENT_BYTES = MAX_DOCUMENT_BYTES_V2;
export const MAX_PAGES = MAX_PAGES_V2;
export const MAX_BLOCKS_PER_PAGE = MAX_COMPONENTS_PER_PAGE;
export const MAX_FIELDS_PER_COLLECTION = MAX_FIELDS_PER_COLLECTION_V2;
export const MAX_COLLECTIONS = MAX_COLLECTIONS_V2;

export const FIELD_TYPES = ['text', 'longText', 'email', 'number', 'select', 'date', 'checkbox'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** Legacy V1 block types, kept so V1 snapshots remain parseable. */
export const LEGACY_BLOCK_TYPES = ['heading', 'text', 'callout', 'divider', 'form', 'records', 'link'] as const;
export const BLOCK_TYPES = LEGACY_BLOCK_TYPES;
export type BlockType = (typeof LEGACY_BLOCK_TYPES)[number];
export type CalloutTone = 'note' | 'warning' | 'success';

export const THEMES = ['light', 'paper', 'moss', 'lacquer'] as const;
export type DocumentTheme = (typeof THEMES)[number];
export type AppTheme = DocumentTheme;
const V1_THEMES = ['lacquer', 'paper', 'moss'] as const;
const V1_CALLOUT_TONES = ['note', 'warning', 'success'] as const;
export const CALLOUT_TONES = ['note', 'info', 'warning', 'success', 'error'] as const;

const keySchema = z.string().regex(KEY_PATTERN);
const uuidV4Schema = z.string().regex(UUID_V4_PATTERN);

export function isAllowedLinkUrl(value: string): boolean {
  if (!value || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return Boolean(url.hostname);
    if (url.protocol === 'mailto:') return url.pathname.length > 0;
    if (url.protocol === 'tel:') return /^\+?[0-9][0-9\s().-]*$/.test(url.pathname);
    return false;
  } catch {
    return false;
  }
}

export function isAllowedImageUrl(value: string): boolean {
  if (!value || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
}

// ---------- V1 legacy schemas (read compatibility only) ----------

const fieldSchemaV1 = z
  .strictObject({
    key: keySchema,
    label: z.string().min(1).max(80),
    type: z.enum(FIELD_TYPES),
    required: z.boolean(),
    help: z.string().max(160).optional(),
    options: z.array(z.string().min(1).max(60)).min(1).max(20).optional(),
  })
  .superRefine((field, ctx) => {
    if (field.type === 'select') {
      if (!field.options) {
        ctx.addIssue({ code: 'custom', path: ['options'], message: copy.validation.document.invalidOptions });
      } else if (new Set(field.options).size !== field.options.length) {
        ctx.addIssue({ code: 'custom', path: ['options'], message: copy.validation.document.duplicateOption });
      }
    } else if (field.options !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: copy.validation.document.optionsOnlyForSelect });
    }
  });

const collectionSchemaV1 = z
  .strictObject({
    key: keySchema,
    name: z.string().min(1).max(60),
    publicRead: z.boolean(),
    fields: z.array(fieldSchemaV1).min(1).max(12),
  })
  .superRefine((collection, ctx) => {
    const seen = new Set<string>();
    collection.fields.forEach((field, index) => {
      if (seen.has(field.key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['fields', index, 'key'],
          message: copy.validation.document.duplicateFieldKey,
        });
      }
      seen.add(field.key);
    });
  });

const headingBlockSchemaV1 = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('heading'),
  text: z.string().min(1).max(140),
  level: z.union([z.literal(2), z.literal(3)]),
});
const textBlockSchemaV1 = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('text'),
  body: z.string().min(1).max(2000),
});
const calloutBlockSchemaV1 = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('callout'),
  tone: z.enum(V1_CALLOUT_TONES),
  title: z.string().max(80).optional(),
  body: z.string().min(1).max(400),
});
const dividerBlockSchemaV1 = z.strictObject({ id: uuidV4Schema, type: z.literal('divider') });
const formBlockSchemaV1 = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('form'),
  collectionKey: keySchema,
  submitLabel: z.string().min(1).max(40),
  successTitle: z.string().min(1).max(80),
  successText: z.string().min(1).max(300),
  privacyNote: z.string().max(240).optional(),
});
const recordsBlockSchemaV1 = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('records'),
  collectionKey: keySchema,
  columns: z.array(keySchema).min(1).max(6),
  limit: z.number().int().min(5).max(50),
  emptyText: z.string().min(1).max(160),
});
const linkTargetSchemaV1 = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('page'), pageId: uuidV4Schema }),
  z.strictObject({
    type: z.literal('url'),
    url: z.string().min(1).refine(isAllowedLinkUrl, { message: copy.render.validation.invalidLinkUrl }),
  }),
]);
const linkBlockSchemaV1 = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('link'),
  label: z.string().min(1).max(40),
  target: linkTargetSchemaV1,
});

export const legacyBlockSchema = z.discriminatedUnion('type', [
  headingBlockSchemaV1,
  textBlockSchemaV1,
  calloutBlockSchemaV1,
  dividerBlockSchemaV1,
  formBlockSchemaV1,
  recordsBlockSchemaV1,
  linkBlockSchemaV1,
]);
export type Block = z.infer<typeof legacyBlockSchema>;
export type FormBlock = Extract<Block, { type: 'form' }>;
export type RecordsBlock = Extract<Block, { type: 'records' }>;
export type LinkBlock = Extract<Block, { type: 'link' }>;

const pagePathSchema = z
  .string()
  .refine((value) => value === '' || PAGE_PATH_PATTERN.test(value), {
    message: copy.validation.document.invalidFormat,
  });

const pageSchemaV1 = z.strictObject({
  id: uuidV4Schema,
  path: pagePathSchema,
  title: z.string().min(1).max(80),
  width: z.enum(['narrow', 'wide']),
  blocks: z.array(legacyBlockSchema).max(40),
});
export type PageV1 = z.infer<typeof pageSchemaV1>;
/** Legacy Page alias retained for legacy pure helpers until replaced by V2 commands. */
export type Page = PageV1;

export const appDocumentSchemaV1 = z
  .strictObject({
    schemaVersion: z.literal(1),
    theme: z.enum(V1_THEMES),
    collections: z.array(collectionSchemaV1),
    pages: z.array(pageSchemaV1).min(1).max(8),
  })
  .superRefine((doc, ctx) => {
    if (doc.pages[0] && doc.pages[0].path !== '') {
      ctx.addIssue({ code: 'custom', path: ['pages', 0, 'path'], message: copy.validation.document.firstPagePath });
    }
    const seenPagePaths = new Set<string>();
    const seenPageIds = new Set<string>();
    const seenCollectionKeys = new Set<string>();
    const seenBlockIds = new Set<string>();
    doc.collections.forEach((collection, index) => {
      if (seenCollectionKeys.has(collection.key)) {
        ctx.addIssue({ code: 'custom', path: ['collections', index, 'key'], message: copy.validation.document.duplicateCollectionKey });
      }
      seenCollectionKeys.add(collection.key);
    });
    doc.pages.forEach((page, pageIndex) => {
      if (pageIndex > 0 && page.path === '') {
        ctx.addIssue({ code: 'custom', path: ['pages', pageIndex, 'path'], message: copy.validation.document.nonFirstPagePath });
      }
      if (seenPagePaths.has(page.path)) {
        ctx.addIssue({ code: 'custom', path: ['pages', pageIndex, 'path'], message: copy.validation.document.duplicatePagePath });
      }
      seenPagePaths.add(page.path);
      if (seenPageIds.has(page.id)) {
        ctx.addIssue({ code: 'custom', path: ['pages', pageIndex, 'id'], message: copy.validation.document.duplicatePageId });
      }
      seenPageIds.add(page.id);
      page.blocks.forEach((block, blockIndex) => {
        if (seenBlockIds.has(block.id)) {
          ctx.addIssue({ code: 'custom', path: ['pages', pageIndex, 'blocks', blockIndex, 'id'], message: copy.validation.document.duplicateBlockId });
        }
        seenBlockIds.add(block.id);
      });
    });
  });

export type AppDocumentV1 = z.infer<typeof appDocumentSchemaV1>;

// ---------- V2 schemas ----------

const fieldSchemaV2 = z
  .strictObject({
    key: keySchema,
    label: z.string().min(1).max(80),
    type: z.enum(FIELD_TYPES),
    required: z.boolean(),
    help: z.string().max(160).optional(),
    options: z.array(z.string().min(1).max(60)).min(1).max(50).optional(),
    placeholder: z.string().max(140).optional(),
    minLength: z.number().int().min(0).max(5000).optional(),
    maxLength: z.number().int().min(1).max(5000).optional(),
    min: z.number().min(-1e12).max(1e12).optional(),
    max: z.number().min(-1e12).max(1e12).optional(),
    defaultValue: z.string().max(500).optional(),
    format: z.enum(['none', 'phone']).optional(),
  })
  .superRefine((field, ctx) => {
    if (field.type === 'select') {
      if (field.options) {
        if (field.options.length < 1 || field.options.length > 50) {
          ctx.addIssue({ code: 'custom', path: ['options'], message: copy.render.validation.invalidOptions });
        }
        if (new Set(field.options).size !== field.options.length) {
          ctx.addIssue({ code: 'custom', path: ['options'], message: copy.validation.document.duplicateOption });
        }
      }
    } else if (field.options !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: copy.validation.document.optionsOnlyForSelect });
    }
    if (field.minLength !== undefined && field.maxLength !== undefined && field.minLength > field.maxLength) {
      ctx.addIssue({ code: 'custom', path: ['minLength'], message: copy.validation.document.invalidValue });
    }
    if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
      ctx.addIssue({ code: 'custom', path: ['min'], message: copy.validation.document.invalidValue });
    }
  });

export const collectionSchemaV2 = z
  .strictObject({
    key: keySchema,
    name: z.string().min(1).max(60),
    publicRead: z.boolean(),
    fields: z.array(fieldSchemaV2).max(MAX_FIELDS_PER_COLLECTION_V2),
  })
  .superRefine((collection, ctx) => {
    const seen = new Set<string>();
    collection.fields.forEach((field, index) => {
      if (seen.has(field.key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['fields', index, 'key'],
          message: copy.validation.document.duplicateFieldKey,
        });
      }
      seen.add(field.key);
    });
  });

export type Field = z.infer<typeof fieldSchemaV2>;
export type Collection = z.infer<typeof collectionSchemaV2>;

export { FIELD_NODE_TO_FIELD_TYPE } from './form-binding';

export const pageSchemaV2 = z.strictObject({
  id: uuidV4Schema,
  path: pagePathSchema,
  title: z.string().max(80),
  width: z.enum(['narrow', 'wide', 'xl', 'full']),
  backgroundColor: colorValueSchema.optional(),
  seoDescription: z.string().max(160).optional(),
  nodes: z.array(canvasNodeSchema).max(MAX_COMPONENTS_PER_PAGE),
});
export type PageV2 = z.infer<typeof pageSchemaV2>;

export const themeOverridesSchema = z.strictObject({
  primary: hexColorSchema.optional(),
  onPrimary: hexColorSchema.optional(),
  bg: hexColorSchema.optional(),
  surface: hexColorSchema.optional(),
  text: hexColorSchema.optional(),
  muted: hexColorSchema.optional(),
  accent: hexColorSchema.optional(),
  radiusScale: z.enum(['sharp', 'soft', 'rounded']).optional(),
  fontPairing: z.enum(['geist', 'editorial', 'mono']).optional(),
});
export type ThemeOverrides = z.infer<typeof themeOverridesSchema>;

export const appDocumentSchemaV2 = z
  .strictObject({
    schemaVersion: z.literal(2),
    theme: z.enum(THEMES),
    themeOverrides: themeOverridesSchema.optional(),
    collections: z.array(collectionSchemaV2).max(MAX_COLLECTIONS_V2),
    pages: z.array(pageSchemaV2).min(1).max(MAX_PAGES_V2),
  })
  .superRefine((doc, ctx) => {
    const homePages = doc.pages.filter((p) => p.path === '');
    if (homePages.length !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['pages'],
        message: copy.render.validation.invalidPagePath,
      });
    }

    const seenPagePaths = new Set<string>();
    const seenPageIds = new Set<string>();
    const seenCollectionKeys = new Set<string>();
    const seenNodeIds = new Set<string>();

    doc.collections.forEach((collection, index) => {
      if (seenCollectionKeys.has(collection.key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['collections', index, 'key'],
          message: copy.validation.document.duplicateCollectionKey,
        });
      }
      seenCollectionKeys.add(collection.key);
    });

    doc.pages.forEach((page, pageIndex) => {
      if (seenPagePaths.has(page.path)) {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', pageIndex, 'path'],
          message: copy.validation.document.duplicatePagePath,
        });
      }
      seenPagePaths.add(page.path);
      if (seenPageIds.has(page.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', pageIndex, 'id'],
          message: copy.validation.document.duplicatePageId,
        });
      }
      seenPageIds.add(page.id);

      const pageNodes = page.nodes.length;
      if (pageNodes > MAX_COMPONENTS_PER_PAGE) {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', pageIndex, 'nodes'],
          message: copy.render.validation.tooManyNodes,
        });
      }

      walkNodes(page.nodes, (node, ancestors, depth) => {
        if (seenNodeIds.has(node.id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['pages', pageIndex, 'nodes'],
            message: copy.validation.document.duplicateBlockId,
          });
        }
        seenNodeIds.add(node.id);

        if (!isContainerComponentType(node.type) && node.children.length > 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['pages', pageIndex, 'nodes'],
            message: copy.validation.document.invalidValue,
          });
        }

        if (depth > MAX_NODE_DEPTH) {
          ctx.addIssue({
            code: 'custom',
            path: ['pages', pageIndex, 'nodes'],
            message: copy.render.validation.tooDeepNodes,
          });
        }

        if (node.type === 'tabs') {
          const tabIds = new Set(node.props.tabs.map((tab) => tab.id));
          if (tabIds.size !== node.props.tabs.length) {
            ctx.addIssue({
              code: 'custom',
              path: ['pages', pageIndex, 'nodes'],
              message: copy.validation.document.duplicateOption,
            });
          }
        }
      });

      // Validate slot references for direct children of tab containers.
      const checkSlots = (nodes: readonly CanvasNode[]): void => {
        for (const node of nodes) {
          if (node.type === 'tabs') {
            const validSlots = new Set(node.props.tabs.map((tab) => tab.id));
            for (const child of node.children) {
              if (child.slot && !validSlots.has(child.slot)) {
                ctx.addIssue({
                  code: 'custom',
                  path: ['pages', pageIndex, 'nodes'],
                  message: copy.render.validation.invalidTabSlot,
                });
              }
            }
          }
          if (node.children.length > 0) checkSlots(node.children);
        }
      };
      checkSlots(page.nodes);
    });

    if (measureMaxDepth(doc.pages.flatMap((page) => page.nodes)) > MAX_NODE_DEPTH) {
      ctx.addIssue({
        code: 'custom',
        path: ['pages'],
        message: copy.render.validation.tooDeepNodes,
      });
    }
    if (countNodes(doc.pages.flatMap((page) => page.nodes)) > MAX_TOTAL_NODES) {
      ctx.addIssue({
        code: 'custom',
        path: ['pages'],
        message: copy.render.validation.tooManyNodes,
      });
    }
  });

export type AppDocumentV2 = z.infer<typeof appDocumentSchemaV2>;
export type AppDocument = AppDocumentV2;

export interface DocumentIssue {
  code: string;
  message: string;
  path: string;
  fieldPath: string;
  pageId?: string;
  /** Component node id in V2 (also mirrored to blockId for compatibility). */
  nodeId?: string;
  blockId?: string;
}

export type DocumentValidationResult =
  | { ok: true; document: AppDocumentV2 }
  | { ok: false; issues: DocumentIssue[] };

type PathSegment = string | number | symbol;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function locationForPath(
  input: unknown,
  segments: readonly PathSegment[],
): { pageId?: string; nodeId?: string } {
  let node: unknown = input;
  let lastProperty: string | number | undefined;
  let pageId: string | undefined;
  let nodeId: string | undefined;

  for (const segment of segments) {
    const key: string | number | undefined =
      typeof segment === 'number'
        ? segment
        : typeof segment === 'string' && Array.isArray(node) && /^\d+$/.test(segment)
          ? Number(segment)
          : typeof segment === 'string'
            ? segment
            : undefined;
    if (key === undefined) break;

    if (typeof key === 'number' && Array.isArray(node)) {
      const item: unknown = node[key];
      if ((lastProperty === 'pages') && isRecord(item) && typeof item.id === 'string') {
        pageId = item.id;
        nodeId = undefined;
      } else if ((lastProperty === 'nodes' || lastProperty === 'blocks' || lastProperty === 'children') && isRecord(item) && typeof item.id === 'string') {
        nodeId = item.id;
      }
      node = item;
      lastProperty = key;
    } else if (typeof key === 'string' && isRecord(node)) {
      lastProperty = key;
      node = node[key];
    } else {
      break;
    }
  }
  return { pageId, ...(nodeId !== undefined ? { nodeId } : {}) };
}

function formatPath(segments: readonly PathSegment[]): string {
  return segments.filter((segment) => typeof segment !== 'symbol').map(String).join('.');
}

function localizedZodMessage(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case 'unrecognized_keys':
      return copy.validation.document.unknownProperty;
    case 'too_big':
      return copy.validation.document.tooLong;
    case 'too_small':
      return copy.validation.document.tooShort;
    case 'invalid_format':
      return copy.validation.document.invalidFormat;
    case 'invalid_value':
      return copy.validation.document.invalidValue;
    case 'invalid_type':
      return copy.validation.document.invalidType;
    case 'custom':
      return issue.message;
    default:
      return copy.validation.document.invalid;
  }
}

function issuesFromZod(error: z.ZodError, input: unknown): DocumentIssue[] {
  return error.issues.map((issue) => {
    const segments = issue.path ?? [];
    const path = formatPath(segments);
    const loc = locationForPath(input, segments);
    return {
      code: issue.code,
      message: localizedZodMessage(issue),
      path,
      fieldPath: path,
      ...(loc.pageId !== undefined ? { pageId: loc.pageId } : {}),
      ...(loc.nodeId !== undefined ? { nodeId: loc.nodeId, blockId: loc.nodeId } : {}),
    };
  });
}

function singleIssue(code: string, message: string): DocumentValidationResult {
  return { ok: false, issues: [{ code, message, path: '', fieldPath: '' }] };
}

/**
 * Draft envelope validator. Accepts V1 JSON (migrating in memory to V2) or V2 JSON.
 * Allows temporarily empty text URLs and broken data references during editing;
 * referential/binding completeness is enforced by `validateForPublish`.
 */
export function validateDocument(input: unknown): DocumentValidationResult {
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(input);
  } catch {
    return singleIssue('invalid_document', copy.validation.document.invalid);
  }
  if (serialized === undefined) {
    return singleIssue('invalid_document', copy.validation.document.invalid);
  }
  if (new TextEncoder().encode(serialized).length > MAX_DOCUMENT_BYTES) {
    return singleIssue('document_too_large', copy.validation.document.size);
  }

  if (isRecord(input) && input.schemaVersion === 1) {
    const v1 = appDocumentSchemaV1.safeParse(input);
    if (!v1.success) return { ok: false, issues: issuesFromZod(v1.error, input) };
    return { ok: true, document: migrateV1toV2(v1.data) };
  }

  const result = appDocumentSchemaV2.safeParse(input);
  if (!result.success) return { ok: false, issues: issuesFromZod(result.error, input) };
  return { ok: true, document: result.data };
}

export const parseStoredDocument = validateDocument;

export type PublishValidationResult =
  | { ok: true; document: AppDocumentV2 }
  | { ok: false; issues: DocumentIssue[] };

/**
 * Strict graph, binding, accessibility, and content validation for publication.
 * Hidden nodes (`hidden: true`) and their subtrees are excluded from publication checks.
 */
export function validateForPublish(input: unknown): PublishValidationResult {
  const structural = validateDocument(input);
  if (!structural.ok) return structural;
  const document = structural.document;
  const issues: DocumentIssue[] = [];

  const pushIssue = (
    code: string,
    message: string,
    pageId: string,
    nodeId?: string,
    field = 'nodes',
  ): void => {
    issues.push({
      code,
      message,
      path: nodeId ? `pages.${field}.${nodeId}` : `pages.${field}`,
      fieldPath: nodeId ? `node.${nodeId}` : `page.${pageId}`,
      pageId,
      ...(nodeId ? { nodeId, blockId: nodeId } : {}),
    });
  };

  const collectionsByKey = new Map(document.collections.map((c) => [c.key, c]));
  const pageIds = new Set(document.pages.map((p) => p.id));

  for (const page of document.pages) {
    if (page.title.trim().length === 0) {
      pushIssue('empty_page_title', copy.render.validation.emptyPageTitle, page.id);
    }
    const nodeIdsOnPage = new Set<string>();
    const collectIds = (nodes: readonly CanvasNode[]): void => {
      for (const n of nodes) {
        nodeIdsOnPage.add(n.id);
        if (n.children.length) collectIds(n.children);
      }
    };
    collectIds(page.nodes);

    const visit = (nodes: readonly CanvasNode[], formAncestors: readonly string[]): void => {
      for (const node of nodes) {
        if (node.hidden) continue;
        const nodeId = node.id;

        switch (node.type) {
          case 'heading':
            if (node.props.text.trim().length === 0) {
              pushIssue('empty_text', copy.render.validation.emptyTextContent, page.id, nodeId);
            }
            break;
          case 'text':
            if (node.props.body.trim().length === 0) {
              pushIssue('empty_text', copy.render.validation.emptyTextContent, page.id, nodeId);
            }
            break;
          case 'callout':
            if (node.props.body.trim().length === 0) {
              pushIssue('empty_text', copy.render.validation.emptyTextContent, page.id, nodeId);
            }
            break;
          case 'link': {
            if (node.props.label.trim().length === 0) {
              pushIssue('empty_link_label', copy.render.validation.emptyLinkLabel, page.id, nodeId);
            }
            const target = node.props.target;
            if (target.type === 'page') {
              if (!target.pageId || !pageIds.has(target.pageId)) {
                pushIssue('missing_link_target', copy.render.validation.missingLinkTarget, page.id, nodeId);
              } else if (target.pageId === page.id) {
                pushIssue('self_link', copy.render.validation.selfLink, page.id, nodeId);
              }
            } else if (!isAllowedLinkUrl(target.url)) {
              pushIssue('invalid_link_url', copy.render.validation.invalidLinkUrl, page.id, nodeId);
            }
            break;
          }
          case 'button': {
            if (node.props.label.trim().length === 0) {
              pushIssue('empty_link_label', copy.render.validation.emptyLinkLabel, page.id, nodeId);
            }
            const action = node.props.action;
            if (action.kind === 'page' && (!action.pageId || !pageIds.has(action.pageId))) {
              pushIssue('missing_link_target', copy.render.validation.missingLinkTarget, page.id, nodeId);
            } else if (action.kind === 'url' && !isAllowedLinkUrl(action.url)) {
              pushIssue('invalid_link_url', copy.render.validation.invalidLinkUrl, page.id, nodeId);
            } else if (action.kind === 'anchor' && (!action.targetNodeId || !nodeIdsOnPage.has(action.targetNodeId))) {
              pushIssue('invalid_anchor_target', copy.render.validation.invalidAnchorTarget, page.id, nodeId);
            }
            break;
          }
          case 'icon':
            if (!isCuratedIconName(node.props.icon)) {
              pushIssue('invalid_icon', copy.validation.document.invalidValue, page.id, nodeId);
            }
            if (!node.props.decorative && !(node.props.label ?? '').trim()) {
              pushIssue('icon_label_required', copy.render.validation.iconLabelRequired, page.id, nodeId);
            }
            break;
          case 'quote':
            if (node.props.quote.trim().length === 0) {
              pushIssue('empty_text', copy.render.validation.emptyTextContent, page.id, nodeId);
            }
            break;
          case 'list':
            if (!node.props.items.some((item) => item.trim().length > 0)) {
              pushIssue('empty_text', copy.render.validation.emptyTextContent, page.id, nodeId);
            }
            break;
          case 'image': {
            if (node.props.source === 'url') {
              if (!isAllowedImageUrl(node.props.url ?? '')) {
                pushIssue('invalid_image_url', copy.render.validation.invalidImageUrl, page.id, nodeId);
              }
            }
            if (!node.props.decorative && !(node.props.alt ?? '').trim()) {
              pushIssue('alt_required', copy.render.validation.altRequired, page.id, nodeId);
            }
            break;
          }
          case 'accordion':
            for (const item of node.props.items) {
              if (!item.title.trim() || !item.body.trim()) {
                pushIssue('empty_text', copy.render.validation.emptyTextContent, page.id, nodeId);
                break;
              }
            }
            break;
          case 'form': {
            if (formAncestors.length > 0) {
              pushIssue('nested_form', copy.render.validation.nestedForm, page.id, nodeId);
            }
            const collection = collectionsByKey.get(node.props.collectionKey);
            if (!node.props.collectionKey || !KEY_PATTERN.test(node.props.collectionKey) || !collection) {
              pushIssue('missing_collection', copy.render.validation.missingCollection, page.id, nodeId);
            }
            if (!node.props.submitLabel.trim() || !node.props.successTitle.trim()) {
              pushIssue('empty_text', copy.render.validation.emptyTextContent, page.id, nodeId);
            }
            if (collection) {
              const resolved = resolveFormFields(node, document.collections);
              const visibleResolved = resolved.errors.length;
              if (visibleResolved === 0 && resolved.effectiveFields.length === 0 && resolved.entries.length === 0) {
                pushIssue('empty_form', copy.render.validation.emptyForm, page.id, nodeId);
              }
              for (const error of resolved.errors) {
                pushIssue(error.code, error.message, page.id, error.nodeId ?? nodeId);
              }
              for (const entry of resolved.entries) {
                if (!entry.effectiveField || entry.effectiveField.type !== 'select') continue;
                const opts = entry.effectiveField.options;
                if (!opts || opts.length < 1 || opts.length > 50 || opts.some((o) => !o.trim())) {
                  pushIssue(
                    'invalid_options',
                    copy.render.validation.invalidOptions,
                    page.id,
                    entry.node.id,
                  );
                }
              }
            }
            break;
          }
          case 'records': {
            const collection = collectionsByKey.get(node.props.collectionKey);
            if (!collection) {
              pushIssue('missing_collection', copy.render.validation.missingCollection, page.id, nodeId);
            } else {
              if (!collection.publicRead) {
                pushIssue('collection_not_public', copy.render.validation.collectionNotPublic, page.id, nodeId);
              }
              const fieldKeys = new Set(collection.fields.map((f) => f.key));
              const seenCols = new Set<string>();
              for (const col of node.props.columns) {
                if (!fieldKeys.has(col)) {
                  pushIssue('missing_column', copy.render.validation.missingColumn, page.id, nodeId);
                }
                if (seenCols.has(col)) {
                  pushIssue('duplicate_column', copy.render.validation.duplicateColumn, page.id, nodeId);
                }
                seenCols.add(col);
              }
              if (node.props.columns.length === 0) {
                pushIssue('missing_column', copy.render.validation.missingColumn, page.id, nodeId);
              }
            }
            break;
          }
          case 'stat': {
            if (node.props.source !== 'manual') {
              const collection = node.props.collectionKey
                ? collectionsByKey.get(node.props.collectionKey)
                : undefined;
              if (!collection) {
                pushIssue('missing_collection', copy.render.validation.missingCollection, page.id, nodeId);
              } else if (!collection.publicRead) {
                pushIssue('collection_not_public', copy.render.validation.collectionNotPublic, page.id, nodeId);
              }
            } else if (!(node.props.manualValue ?? '').trim()) {
              pushIssue('empty_text', copy.render.validation.emptyTextContent, page.id, nodeId);
            }
            break;
          }
          default:
            break;
        }

        if (isFormFieldNode(node) && formAncestors.length === 0) {
          pushIssue('standalone_field', copy.render.validation.standaloneField, page.id, nodeId);
        }

        const nextFormAncestors =
          node.type === 'form' ? [...formAncestors, node.id] : formAncestors;
        if (node.children.length > 0) visit(node.children, nextFormAncestors);
      }
    };

    visit(page.nodes, []);
  }

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, document };
}

export type { CanvasNode, ComponentType };
