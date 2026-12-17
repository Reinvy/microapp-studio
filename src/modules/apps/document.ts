import { z } from 'zod';
import { copy } from '@/lib/copy';

export const MAX_DOCUMENT_BYTES = 100 * 1024;
export const MAX_PAGES = 8;
export const MAX_BLOCKS_PER_PAGE = 40;
export const MAX_FIELDS_PER_COLLECTION = 12;

export const KEY_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
export const PAGE_PATH_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
export const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const FIELD_TYPES = ['text', 'longText', 'email', 'number', 'select', 'date', 'checkbox'] as const;
export const BLOCK_TYPES = ['heading', 'text', 'callout', 'divider', 'form', 'records', 'link'] as const;
export const THEMES = ['lacquer', 'paper', 'moss'] as const;
export const CALLOUT_TONES = ['note', 'warning', 'success'] as const;

export type FieldType = (typeof FIELD_TYPES)[number];
export type BlockType = (typeof BLOCK_TYPES)[number];
export type AppTheme = (typeof THEMES)[number];
export type CalloutTone = (typeof CALLOUT_TONES)[number];

const keySchema = z.string().regex(KEY_PATTERN);
const uuidV4Schema = z.string().regex(UUID_V4_PATTERN);

export function isAllowedLinkUrl(value: string): boolean {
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

const fieldSchema = z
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
        ctx.addIssue({
          code: 'custom',
          path: ['options'],
          message: copy.validation.document.invalidOptions,
        });
      } else if (new Set(field.options).size !== field.options.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['options'],
          message: copy.validation.document.duplicateOption,
        });
      }
    } else if (field.options !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: copy.validation.document.optionsOnlyForSelect,
      });
    }
  });

const collectionSchema = z
  .strictObject({
    key: keySchema,
    name: z.string().min(1).max(60),
    publicRead: z.boolean(),
    fields: z.array(fieldSchema).min(1).max(MAX_FIELDS_PER_COLLECTION),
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

const headingBlockSchema = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('heading'),
  text: z.string().min(1).max(140),
  level: z.union([z.literal(2), z.literal(3)]),
});

const textBlockSchema = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('text'),
  body: z.string().min(1).max(2000),
});

const calloutBlockSchema = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('callout'),
  tone: z.enum(CALLOUT_TONES),
  title: z.string().max(80).optional(),
  body: z.string().min(1).max(400),
});

const dividerBlockSchema = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('divider'),
});

const formBlockSchema = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('form'),
  collectionKey: keySchema,
  submitLabel: z.string().min(1).max(40),
  successTitle: z.string().min(1).max(80),
  successText: z.string().min(1).max(300),
  privacyNote: z.string().max(240).optional(),
});

const recordsBlockSchema = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('records'),
  collectionKey: keySchema,
  columns: z.array(keySchema).min(1).max(6),
  limit: z.number().int().min(5).max(50),
  emptyText: z.string().min(1).max(160),
});

const linkTargetSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('page'),
    pageId: uuidV4Schema,
  }),
  z.strictObject({
    type: z.literal('url'),
    url: z
      .string()
      .min(1)
      .refine(isAllowedLinkUrl, { message: copy.validation.document.invalidLinkUrl }),
  }),
]);

const linkBlockSchema = z.strictObject({
  id: uuidV4Schema,
  type: z.literal('link'),
  label: z.string().min(1).max(40),
  target: linkTargetSchema,
});

export const blockSchema = z.discriminatedUnion('type', [
  headingBlockSchema,
  textBlockSchema,
  calloutBlockSchema,
  dividerBlockSchema,
  formBlockSchema,
  recordsBlockSchema,
  linkBlockSchema,
]);

const pagePathSchema = z
  .string()
  .refine((value) => value === '' || PAGE_PATH_PATTERN.test(value), {
    message: copy.validation.document.invalidFormat,
  });

const pageSchema = z.strictObject({
  id: uuidV4Schema,
  path: pagePathSchema,
  title: z.string().min(1).max(80),
  width: z.enum(['narrow', 'wide']),
  blocks: z.array(blockSchema).max(MAX_BLOCKS_PER_PAGE),
});

export const appDocumentSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    theme: z.enum(THEMES),
    collections: z.array(collectionSchema),
    pages: z.array(pageSchema).min(1).max(MAX_PAGES),
  })
  .superRefine((doc, ctx) => {
    if (doc.pages[0] && doc.pages[0].path !== '') {
      ctx.addIssue({
        code: 'custom',
        path: ['pages', 0, 'path'],
        message: copy.validation.document.firstPagePath,
      });
    }

    const seenPagePaths = new Set<string>();
    const seenPageIds = new Set<string>();
    const seenCollectionKeys = new Set<string>();
    const seenBlockIds = new Set<string>();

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
      if (pageIndex > 0 && page.path === '') {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', pageIndex, 'path'],
          message: copy.validation.document.nonFirstPagePath,
        });
      }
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

      page.blocks.forEach((block, blockIndex) => {
        if (seenBlockIds.has(block.id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['pages', pageIndex, 'blocks', blockIndex, 'id'],
            message: copy.validation.document.duplicateBlockId,
          });
        }
        seenBlockIds.add(block.id);
      });
    });
  });

export type Field = z.infer<typeof fieldSchema>;
export type Collection = z.infer<typeof collectionSchema>;
export type Block = z.infer<typeof blockSchema>;
export type Page = z.infer<typeof pageSchema>;
export type AppDocumentV1 = z.infer<typeof appDocumentSchema>;
export type FormBlock = Extract<Block, { type: 'form' }>;
export type RecordsBlock = Extract<Block, { type: 'records' }>;
export type LinkBlock = Extract<Block, { type: 'link' }>;

export interface DocumentIssue {
  code: string;
  message: string;
  path: string;
  fieldPath: string;
  pageId?: string;
  blockId?: string;
}

export type DocumentValidationResult =
  | { ok: true; document: AppDocumentV1 }
  | { ok: false; issues: DocumentIssue[] };

type PathSegment = string | number | symbol;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function segmentKey(segment: PathSegment, node: unknown): string | number | undefined {
  if (typeof segment === 'symbol') return undefined;
  if (typeof segment === 'number') return segment;
  if (Array.isArray(node) && /^\d+$/.test(segment)) return Number(segment);
  return segment;
}

function locationForPath(
  input: unknown,
  segments: readonly PathSegment[],
): { pageId?: string; blockId?: string } {
  let node: unknown = input;
  let lastProperty: string | number | undefined;
  let pageId: string | undefined;
  let blockId: string | undefined;

  for (const segment of segments) {
    const key = segmentKey(segment, node);
    if (typeof key === 'number' && Array.isArray(node)) {
      const item: unknown = node[key];
      if (lastProperty === 'pages' && isRecord(item) && typeof item.id === 'string') {
        pageId = item.id;
        blockId = undefined;
      } else if (lastProperty === 'blocks' && isRecord(item) && typeof item.id === 'string') {
        blockId = item.id;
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

  return { pageId, blockId };
}

function formatPath(segments: readonly PathSegment[]): string {
  return segments
    .filter((segment) => typeof segment !== 'symbol')
    .map(String)
    .join('.');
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

function zodIssueToDocumentIssue(
  issue: z.core.$ZodIssue,
  input: unknown,
): DocumentIssue {
  const segments = issue.path ?? [];
  const path = formatPath(segments);
  const { pageId, blockId } = locationForPath(input, segments);
  return {
    code: issue.code,
    message: localizedZodMessage(issue),
    path,
    fieldPath: path,
    ...(pageId !== undefined ? { pageId } : {}),
    ...(blockId !== undefined ? { blockId } : {}),
  };
}

function sizeIssue(): DocumentValidationResult {
  return {
    ok: false,
    issues: [
      {
        code: 'document_too_large',
        message: copy.validation.document.size,
        path: '',
        fieldPath: '',
      },
    ],
  };
}

function invalidDocumentIssue(): DocumentValidationResult {
  return {
    ok: false,
    issues: [
      {
        code: 'invalid_document',
        message: copy.validation.document.invalid,
        path: '',
        fieldPath: '',
      },
    ],
  };
}

export function validateDocument(input: unknown): DocumentValidationResult {
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(input);
  } catch {
    return invalidDocumentIssue();
  }
  if (serialized === undefined) {
    return invalidDocumentIssue();
  }
  if (new TextEncoder().encode(serialized).length > MAX_DOCUMENT_BYTES) {
    return sizeIssue();
  }

  const result = appDocumentSchema.safeParse(input);
  if (!result.success) {
    return {
      ok: false,
      issues: result.error.issues.map((issue) => zodIssueToDocumentIssue(issue, input)),
    };
  }
  return { ok: true, document: result.data };
}

export function validateForPublish(input: unknown): DocumentValidationResult {
  const structural = validateDocument(input);
  if (!structural.ok) return structural;

  const document = structural.document;
  const collections = new Map(document.collections.map((collection) => [collection.key, collection]));
  const pageIds = new Set(document.pages.map((page) => page.id));
  const issues: DocumentIssue[] = [];

  const addIssue = (
    code: string,
    message: string,
    segments: readonly PathSegment[],
    pageId: string,
    blockId?: string,
  ): void => {
    const path = formatPath(segments);
    issues.push({
      code,
      message,
      path,
      fieldPath: path,
      pageId,
      ...(blockId !== undefined ? { blockId } : {}),
    });
  };

  document.pages.forEach((page, pageIndex) => {
    page.blocks.forEach((block, blockIndex) => {
      const basePath: PathSegment[] = ['pages', pageIndex, 'blocks', blockIndex];

      if (block.type === 'form') {
        const collection = collections.get(block.collectionKey);
        if (!collection) {
          addIssue(
            'missing_collection',
            copy.validation.document.missingCollection,
            [...basePath, 'collectionKey'],
            page.id,
            block.id,
          );
        }
      }

      if (block.type === 'records') {
        const collection = collections.get(block.collectionKey);
        if (!collection) {
          addIssue(
            'missing_collection',
            copy.validation.document.missingCollection,
            [...basePath, 'collectionKey'],
            page.id,
            block.id,
          );
        } else {
          if (!collection.publicRead) {
            addIssue(
              'collection_not_public',
              copy.validation.document.collectionNotPublic,
              [...basePath, 'collectionKey'],
              page.id,
              block.id,
            );
          }
          const fieldKeys = new Set(collection.fields.map((field) => field.key));
          block.columns.forEach((column, columnIndex) => {
            if (!fieldKeys.has(column)) {
              addIssue(
                'missing_column',
                copy.validation.document.missingColumn,
                [...basePath, 'columns', columnIndex],
                page.id,
                block.id,
              );
            }
          });
        }
      }

      if (block.type === 'link' && block.target.type === 'page') {
        if (!pageIds.has(block.target.pageId)) {
          addIssue(
            'missing_link_target',
            copy.validation.document.missingLinkTarget,
            [...basePath, 'target', 'pageId'],
            page.id,
            block.id,
          );
        } else if (block.target.pageId === page.id) {
          addIssue(
            'self_link',
            copy.validation.document.selfLink,
            [...basePath, 'target', 'pageId'],
            page.id,
            block.id,
          );
        }
      }
    });
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, document };
}
