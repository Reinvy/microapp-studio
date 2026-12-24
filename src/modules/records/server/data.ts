import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { appRecords, appVersions, apps, user } from '@/db/schema';
import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { isUuid } from '@/lib/ids';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { KEY_PATTERN, validateDocument } from '@/modules/apps/document';
import type { AppDocumentV2, Collection, Field, FieldType } from '@/modules/apps/document';
import { validateFieldValues } from '../fields';
import type { RecordListItem } from '../types';
import { insertRecordInTransaction } from './records';

export const RECORDS_PAGE_SIZE = 50;

const ARCHIVED_SAMPLE_SIZE = 20;
const ARCHIVED_MAX_FIELDS = 24;

export type ManagedCollection = Collection & { archived?: boolean };

function logUnexpected(action: string, error: unknown): void {
  getLogger().error({ err: sanitizeError(error), action }, 'records data service failed');
}

function normalizeStatus(value: string): 'draft' | 'published' {
  return value === 'published' ? 'published' : 'draft';
}

function toIsoDate(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function asDataRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function isScalarValue(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function inferFieldType(values: readonly unknown[]): FieldType {
  const nonEmpty = values.filter(
    (value) => value !== null && value !== undefined && value !== '',
  );
  if (nonEmpty.some((value) => typeof value === 'boolean')) return 'checkbox';
  if (nonEmpty.some((value) => typeof value === 'number')) return 'number';
  if (nonEmpty.some((value) => typeof value === 'string' && value.length > 160)) return 'longText';
  return 'text';
}

function inferArchivedFields(
  samples: readonly Record<string, unknown>[],
  fallbackLabelPrefix = 'Field',
): Field[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const sample of samples) {
    for (const key of Object.keys(sample)) {
      if (seen.has(key) || !KEY_PATTERN.test(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }

  const fields: Field[] = [];
  for (const key of keys.slice(0, ARCHIVED_MAX_FIELDS)) {
    const values = samples.map((sample) => sample[key]);
    const hasScalar = values.some((value) => isScalarValue(value));
    if (!hasScalar) continue;
    fields.push({
      key,
      label: key.length > 0 ? key : fallbackLabelPrefix,
      type: inferFieldType(values),
      required: false,
    });
  }
  return fields;
}

async function loadArchivedCollections(
  appId: string,
  activeCollections: readonly Collection[],
): Promise<ManagedCollection[]> {
  const activeKeys = new Set(activeCollections.map((collection) => collection.key));
  const distinctRows = await db
    .selectDistinct({ collectionKey: appRecords.collectionKey })
    .from(appRecords)
    .where(eq(appRecords.appId, appId));

  const archived: ManagedCollection[] = [];
  for (const row of distinctRows) {
    if (activeKeys.has(row.collectionKey)) continue;
    const sampleRows = await db
      .select({ data: appRecords.data })
      .from(appRecords)
      .where(
        and(eq(appRecords.appId, appId), eq(appRecords.collectionKey, row.collectionKey)),
      )
      .orderBy(desc(appRecords.createdAt))
      .limit(ARCHIVED_SAMPLE_SIZE);
    const fields = inferArchivedFields(sampleRows.map((sample) => asDataRecord(sample.data)));
    archived.push({
      key: row.collectionKey,
      name: row.collectionKey,
      publicRead: false,
      fields,
      archived: true,
    });
  }
  archived.sort((a, b) => a.key.localeCompare(b.key));
  return archived;
}

export interface RecordManagementContext {
  appId: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  published: boolean;
  collections: ManagedCollection[];
  archivedKeys: string[];
}

export async function getRecordManagementContext(
  ownerId: string,
  appId: string,
): Promise<ActionResult<RecordManagementContext>> {
  if (!isUuid(appId)) return actionFail('NOT_FOUND');
  try {
    const appRows = await db
      .select({
        id: apps.id,
        name: apps.name,
        slug: apps.slug,
        status: apps.status,
        publishedVersionId: apps.publishedVersionId,
        draftDocument: apps.draftDocument,
      })
      .from(apps)
      .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
      .limit(1);
    const appRow = appRows[0];
    if (!appRow) return actionFail('NOT_FOUND');

    const published = appRow.status === 'published' && appRow.publishedVersionId !== null;
    let document: AppDocumentV2;
    if (published && appRow.publishedVersionId) {
      const versionRows = await db
        .select({ document: appVersions.document })
        .from(appVersions)
        .where(
          and(eq(appVersions.id, appRow.publishedVersionId), eq(appVersions.appId, appRow.id)),
        )
        .limit(1);
      const versionRow = versionRows[0];
      if (!versionRow) return actionFail('INTERNAL');
      const parsed = validateDocument(versionRow.document);
      if (!parsed.ok) return actionFail('INTERNAL');
      document = parsed.document;
    } else {
      const parsed = validateDocument(appRow.draftDocument);
      if (!parsed.ok) return actionFail('INTERNAL');
      document = parsed.document;
    }

    const archived = await loadArchivedCollections(appRow.id, document.collections);
    const collections: ManagedCollection[] = [
      ...document.collections.map((collection) => ({ ...collection, archived: false })),
      ...archived,
    ];

    return actionOk({
      appId: appRow.id,
      name: appRow.name,
      slug: appRow.slug,
      status: normalizeStatus(appRow.status),
      published,
      collections,
      archivedKeys: archived.map((collection) => collection.key),
    });
  } catch (error) {
    logUnexpected('get-record-context', error);
    return actionFail('INTERNAL');
  }
}

export interface ListRecordsInput {
  collectionKey: string;
  query?: string;
  page?: number;
}

export interface CollectionRecordsPage {
  items: RecordListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function listCollectionRecords(
  ownerId: string,
  appId: string,
  input: ListRecordsInput,
  prefetchedContext?: RecordManagementContext,
): Promise<ActionResult<CollectionRecordsPage>> {
  let resolvedContext: RecordManagementContext;
  if (prefetchedContext && prefetchedContext.appId === appId) {
    resolvedContext = prefetchedContext;
  } else {
    const contextResult = await getRecordManagementContext(ownerId, appId);
    if (!contextResult.ok) return contextResult;
    resolvedContext = contextResult.data;
  }

  const collection = resolvedContext.collections.find(
    (item) => item.key === input.collectionKey,
  );
  if (!collection) return actionFail('NOT_FOUND');

  const query = typeof input.query === 'string' ? input.query.trim() : '';
  const requestedPage = Number.isFinite(input.page) ? Math.trunc(input.page ?? 1) : 1;

  try {
    const where =
      query.length > 0
        ? and(
            eq(appRecords.appId, appId),
            eq(appRecords.collectionKey, collection.key),
            sql`(${appRecords.data}::text ILIKE ${`%${escapeLikePattern(query)}%`} ESCAPE '\\')`,
          )
        : and(eq(appRecords.appId, appId), eq(appRecords.collectionKey, collection.key));

    const countRows = await db
      .select({ value: sql<number>`count(*)::int` })
      .from(appRecords)
      .where(where);
    const total = Number(countRows[0]?.value ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / RECORDS_PAGE_SIZE));
    const page = Math.min(Math.max(1, requestedPage), totalPages);

    const rows = await db
      .select({
        id: appRecords.id,
        data: appRecords.data,
        createdAt: appRecords.createdAt,
        updatedAt: appRecords.updatedAt,
      })
      .from(appRecords)
      .where(where)
      .orderBy(desc(appRecords.createdAt), desc(appRecords.id))
      .limit(RECORDS_PAGE_SIZE)
      .offset((page - 1) * RECORDS_PAGE_SIZE);

    return actionOk({
      items: rows.map((row) => ({
        id: row.id,
        data: asDataRecord(row.data),
        createdAt: toIsoDate(row.createdAt),
        updatedAt: toIsoDate(row.updatedAt),
      })),
      total,
      page,
      pageSize: RECORDS_PAGE_SIZE,
      totalPages,
    });
  } catch (error) {
    logUnexpected('list-records', error);
    return actionFail('INTERNAL');
  }
}

export async function createManualRecord(
  ownerId: string,
  appId: string,
  collectionKey: string,
  raw: Readonly<Record<string, unknown>>,
): Promise<ActionResult<{ id: string }>> {
  if (!isUuid(appId)) return actionFail('NOT_FOUND');
  try {
    return await db.transaction(async (tx) => {
      const userRows = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, ownerId))
        .for('update');
      if (!userRows[0]) return actionFail('NOT_FOUND');

      const appRows = await tx
        .select({
          id: apps.id,
          status: apps.status,
          publishedVersionId: apps.publishedVersionId,
          draftDocument: apps.draftDocument,
        })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      const appRow = appRows[0];
      if (!appRow) return actionFail('NOT_FOUND');

      const now = new Date();
      let document: AppDocumentV2;
      let versionId: string | null = null;

      if (appRow.status === 'published' && appRow.publishedVersionId) {
        const versionRows = await tx
          .select({ id: appVersions.id, document: appVersions.document })
          .from(appVersions)
          .where(
            and(eq(appVersions.id, appRow.publishedVersionId), eq(appVersions.appId, appId)),
          )
          .limit(1);
        const versionRow = versionRows[0];
        if (!versionRow) return actionFail('NOT_FOUND');
        const parsed = validateDocument(versionRow.document);
        if (!parsed.ok) return actionFail('INTERNAL');
        document = parsed.document;
        versionId = versionRow.id;
      } else {
        const parsed = validateDocument(appRow.draftDocument);
        if (!parsed.ok) return actionFail('INTERNAL');
        document = parsed.document;
        versionId = null;
      }

      const collection = document.collections.find((item) => item.key === collectionKey);
      if (!collection) return actionFail('NOT_FOUND');

      const validation = validateFieldValues(collection.fields, raw);
      if (!validation.ok) return actionFail('VALIDATION', validation.fieldErrors);

      return insertRecordInTransaction(tx, {
        ownerId,
        appId,
        versionId,
        collectionKey: collection.key,
        data: validation.data,
        now,
        requirePublishedVersion: false,
      });
    });
  } catch (error) {
    logUnexpected('create-manual-record', error);
    return actionFail('INTERNAL');
  }
}

export async function updateManualRecord(
  ownerId: string,
  appId: string,
  recordId: string,
  collectionKey: string,
  raw: Readonly<Record<string, unknown>>,
): Promise<ActionResult<{ id: string }>> {
  if (!isUuid(appId) || !isUuid(recordId)) return actionFail('NOT_FOUND');
  try {
    return await db.transaction(async (tx) => {
      const userRows = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, ownerId))
        .for('update');
      if (!userRows[0]) return actionFail('NOT_FOUND');

      const appRows = await tx
        .select({
          id: apps.id,
          status: apps.status,
          publishedVersionId: apps.publishedVersionId,
          draftDocument: apps.draftDocument,
        })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      const appRow = appRows[0];
      if (!appRow) return actionFail('NOT_FOUND');

      const recordRows = await tx
        .select({ id: appRecords.id, data: appRecords.data })
        .from(appRecords)
        .where(
          and(
            eq(appRecords.id, recordId),
            eq(appRecords.appId, appId),
            eq(appRecords.collectionKey, collectionKey),
          ),
        )
        .for('update');
      const recordRow = recordRows[0];
      if (!recordRow) return actionFail('NOT_FOUND');
      const existingData = asDataRecord(recordRow.data);

      let document: AppDocumentV2;
      if (appRow.status === 'published' && appRow.publishedVersionId) {
        const versionRows = await tx
          .select({ document: appVersions.document })
          .from(appVersions)
          .where(
            and(eq(appVersions.id, appRow.publishedVersionId), eq(appVersions.appId, appId)),
          )
          .limit(1);
        const versionRow = versionRows[0];
        if (!versionRow) return actionFail('NOT_FOUND');
        const parsed = validateDocument(versionRow.document);
        if (!parsed.ok) return actionFail('INTERNAL');
        document = parsed.document;
      } else {
        const parsed = validateDocument(appRow.draftDocument);
        if (!parsed.ok) return actionFail('INTERNAL');
        document = parsed.document;
      }

      const activeCollection = document.collections.find(
        (item) => item.key === collectionKey,
      );
      let fields: Field[];
      if (activeCollection) {
        fields = activeCollection.fields;
      } else {
        const sampleRows = await tx
          .select({ data: appRecords.data })
          .from(appRecords)
          .where(
            and(eq(appRecords.appId, appId), eq(appRecords.collectionKey, collectionKey)),
          )
          .limit(ARCHIVED_SAMPLE_SIZE);
        fields = inferArchivedFields([
          existingData,
          ...sampleRows.map((sample) => asDataRecord(sample.data)),
        ]);
      }

      const validation = validateFieldValues(fields, raw);
      if (!validation.ok) return actionFail('VALIDATION', validation.fieldErrors);

      await tx
        .update(appRecords)
        .set({ data: { ...existingData, ...validation.data }, updatedAt: new Date() })
        .where(and(eq(appRecords.id, recordId), eq(appRecords.appId, appId)));
      return actionOk({ id: recordId });
    });
  } catch (error) {
    logUnexpected('update-manual-record', error);
    return actionFail('INTERNAL');
  }
}

export async function deleteManualRecord(
  ownerId: string,
  appId: string,
  recordId: string,
  collectionKey?: string,
): Promise<ActionResult<{ id: string }>> {
  if (!isUuid(appId) || !isUuid(recordId)) return actionFail('NOT_FOUND');
  try {
    const appRows = await db
      .select({ id: apps.id })
      .from(apps)
      .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
      .limit(1);
    if (!appRows[0]) return actionFail('NOT_FOUND');

    const deleted = await db
      .delete(appRecords)
      .where(
        and(
          eq(appRecords.id, recordId),
          eq(appRecords.appId, appId),
          ...(collectionKey !== undefined
            ? [eq(appRecords.collectionKey, collectionKey)]
            : []),
        ),
      )
      .returning({ id: appRecords.id });
    if (!deleted[0]) return actionFail('NOT_FOUND');
    return actionOk({ id: deleted[0].id });
  } catch (error) {
    logUnexpected('delete-manual-record', error);
    return actionFail('INTERNAL');
  }
}
