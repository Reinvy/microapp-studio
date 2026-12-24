import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { RenderRecord } from '@/components/app-renderer/AppRenderer';
import { db } from '@/db/client';
import { appRecords } from '@/db/schema';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import type { AppDocumentV2, PageV2 } from '@/modules/apps/document';
import type { CanvasNode } from '@/modules/apps/node-schema';

const MAX_RECORDS_QUERIES_PER_PAGE = 25;

export interface PublicPageData {
  recordsByNode: Record<string, RenderRecord[]>;
  countsByCollection: Record<string, number>;
}

function collectVisibleDataNodes(
  nodes: readonly CanvasNode[],
  ancestorHidden = false,
): CanvasNode[] {
  const result: CanvasNode[] = [];
  for (const node of nodes) {
    const hidden = ancestorHidden || Boolean(node.hidden);
    if (!hidden) result.push(node);
    if (node.children.length > 0) {
      result.push(...collectVisibleDataNodes(node.children, hidden));
    }
  }
  return result;
}

/**
 * Bounded, public-only loader for a single published page.
 * Never queries non-public collections and projects JSONB data down to
 * the requested column keys that belong to public collection fields.
 */
export async function loadPublicPageData(
  appId: string,
  document: AppDocumentV2,
  page: PageV2,
): Promise<PublicPageData> {
  const recordsByNode: Record<string, RenderRecord[]> = {};
  const countsByCollection: Record<string, number> = {};

  try {
    const nodes = collectVisibleDataNodes(page.nodes);
    let recordsQueries = 0;

    for (const node of nodes) {
      if (node.type === 'records') {
        if (recordsQueries >= MAX_RECORDS_QUERIES_PER_PAGE) continue;
        const collection = document.collections.find((c) => c.key === node.props.collectionKey);
        if (!collection || collection.publicRead !== true) continue;
        const columnKeys = Array.from(new Set(node.props.columns)).filter((key) =>
          collection.fields.some((field) => field.key === key),
        );
        if (columnKeys.length === 0) continue;

        recordsQueries += 1;
        const limit = Math.max(1, Math.min(node.props.limit, 50));
        const orderBy =
          node.props.sort === 'oldest'
            ? [asc(appRecords.createdAt), asc(appRecords.id)]
            : [desc(appRecords.createdAt), desc(appRecords.id)];

        const rows = await db
          .select({
            id: appRecords.id,
            data: appRecords.data,
            createdAt: appRecords.createdAt,
          })
          .from(appRecords)
          .where(and(eq(appRecords.appId, appId), eq(appRecords.collectionKey, collection.key)))
          .orderBy(...orderBy)
          .limit(limit);

        recordsByNode[node.id] = rows.map((row) => {
          const projected: Record<string, unknown> = {};
          for (const key of columnKeys) {
            if (Object.prototype.hasOwnProperty.call(row.data, key)) {
              projected[key] = row.data[key];
            }
          }
          return {
            id: row.id,
            data: projected,
            createdAt:
              row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
          };
        });
      } else if (node.type === 'stat') {
        if ((node.props.source ?? 'collectionCount') === 'manual') continue;
        const collectionKey = node.props.collectionKey;
        if (!collectionKey || collectionKey in countsByCollection) continue;
        const collection = document.collections.find((c) => c.key === collectionKey);
        if (!collection || collection.publicRead !== true) continue;

        const countRows = await db
          .select({ value: sql<number>`count(*)::int` })
          .from(appRecords)
          .where(and(eq(appRecords.appId, appId), eq(appRecords.collectionKey, collection.key)));
        countsByCollection[collection.key] = Number(countRows[0]?.value ?? 0);
      }
    }

    return { recordsByNode, countsByCollection };
  } catch (error) {
    getLogger().error(
      { err: sanitizeError(error), action: 'load-public-page-data' },
      'public page data load failed',
    );
    return { recordsByNode: {}, countsByCollection: {} };
  }
}
