import type { RecordsByNode } from '@/components/app-renderer/AppRenderer';
import { validateDocument } from '@/modules/apps/document';
import type { AppDocumentV2, CanvasNode } from '@/modules/apps/document';
import { migrateV1toV2 } from '@/modules/apps/migrate';
import type { TemplateDefinition } from '@/modules/templates/catalog';

const documentCache = new Map<string, AppDocumentV2>();
const recordsCache = new Map<string, RecordsByNode>();

function hashSlug(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function deterministicCreateId(slug: string): () => string {
  const prefix = hashSlug(slug);
  let counter = 0;
  return () => {
    counter += 1;
    return `${prefix}-0000-4000-8000-${counter.toString(16).padStart(12, '0')}`;
  };
}

/**
 * Converts a catalog V1 template into a deterministic V2 document once per slug.
 * Deterministic node IDs keep server HTML and client hydration markup identical.
 */
export function getTemplateV2Document(template: TemplateDefinition): AppDocumentV2 {
  const cached = documentCache.get(template.slug);
  if (cached) return cached;

  const migrated = migrateV1toV2(template.document, deterministicCreateId(template.slug));
  const parsed = validateDocument(migrated);
  const document = parsed.ok ? parsed.document : migrated;
  documentCache.set(template.slug, document);
  return document;
}

export function getTemplateRecordsByNode(template: TemplateDefinition): RecordsByNode {
  const cached = recordsCache.get(template.slug);
  if (cached) return cached;

  const document = getTemplateV2Document(template);
  const byNode: Record<string, Array<{ id: string; data: Record<string, string | number | boolean | null>; createdAt: string }>> = {};

  const visit = (nodes: readonly CanvasNode[]): void => {
    for (const node of nodes) {
      if (node.type === 'records') {
        const key = node.props.collectionKey;
        const rows = template.demoRecords[key] ?? [];
        byNode[node.id] = rows.map((row) => ({
          id: row.id,
          data: { ...row.data },
          createdAt: row.createdAt,
        }));
      }
      if (node.children.length > 0) visit(node.children);
    }
  };

  for (const page of document.pages) visit(page.nodes);
  recordsCache.set(template.slug, byNode);
  return byNode;
}

export function getTemplateFieldCount(template: TemplateDefinition): number {
  return template.document.collections.reduce(
    (sum, collection) => sum + collection.fields.length,
    0,
  );
}
