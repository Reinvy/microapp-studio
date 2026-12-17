import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { appRecords, appVersions, apps, user } from '@/db/schema';
import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { isUuid, newUuidV7 } from '@/lib/ids';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { validateDocument } from '@/modules/apps/document';
import type { AppDocumentV1, Collection } from '@/modules/apps/document';
import { validateFieldValues } from '../fields';
import type { RecordListItem } from '../types';
import { insertRecordInTransaction } from './records';

export const RECORDS_PAGE_SIZE = 50;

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

export interface RecordManagementContext {
  appId: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  published: boolean;
  collections: Collection[];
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
    let document: AppDocumentV1;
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

    return actionOk({
      appId: appRow.id,
      name: appRow.name,
      slug: appRow.slug,
      status: normalizeStatus(appRow.status),
      published,
      collections: document.collections,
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
): Promise<ActionResult<CollectionRecordsPage>> {
  const context = await getRecordManagementContext(ownerId, appId);
  if (!context.ok) return context;
  const collection = context.data.collections.find((item) => item.key === input.collectionKey);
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
      let document: AppDocumentV1;
      let versionId: string;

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
        const draftVersionRows = await tx
          .select({ id: appVersions.id })
          .from(appVersions)
          .where(and(eq(appVersions.appId, appId), eq(appVersions.version, 0)))
          .limit(1);
        const existing = draftVersionRows[0];
        if (existing) {
          versionId = existing.id;
        } else {
          versionId = newUuidV7();
          await tx.insert(appVersions).values({
            id: versionId,
            appId,
            version: 0,
            document: parsed.document,
            createdAt: now,
          });
        }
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
        .select({ id: appRecords.id })
        .from(appRecords)
        .where(
          and(
            eq(appRecords.id, recordId),
            eq(appRecords.appId, appId),
            eq(appRecords.collectionKey, collectionKey),
          ),
        )
        .for('update');
      if (!recordRows[0]) return actionFail('NOT_FOUND');

      let document: AppDocumentV1;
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

      const collection = document.collections.find((item) => item.key === collectionKey);
      if (!collection) return actionFail('NOT_FOUND');

      const validation = validateFieldValues(collection.fields, raw);
      if (!validation.ok) return actionFail('VALIDATION', validation.fieldErrors);

      await tx
        .update(appRecords)
        .set({ data: validation.data, updatedAt: new Date() })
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
      .where(and(eq(appRecords.id, recordId), eq(appRecords.appId, appId)))
      .returning({ id: appRecords.id });
    if (!deleted[0]) return actionFail('NOT_FOUND');
    return actionOk({ id: deleted[0].id });
  } catch (error) {
    logUnexpected('delete-manual-record', error);
    return actionFail('INTERNAL');
  }
}
