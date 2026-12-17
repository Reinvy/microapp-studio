import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { appRecords, appVersions, apps, user } from '@/db/schema';
import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { newUuidV7 } from '@/lib/ids';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import type { RecordsByCollection } from '../types';

export type { PublicRecordRow, RecordsByCollection } from '../types';

export const MAX_RECORDS_PER_APP = 5000;
export const MAX_RECORDS_PER_ACCOUNT = 20000;

function logUnexpected(action: string, error: unknown): void {
  getLogger().error({ err: sanitizeError(error), action }, 'records service failed');
}

export async function loadPublicRecords(appId: string): Promise<RecordsByCollection> {
  try {
    const rows = await db
      .select({
        id: appRecords.id,
        collectionKey: appRecords.collectionKey,
        data: appRecords.data,
        createdAt: appRecords.createdAt,
      })
      .from(appRecords)
      .where(eq(appRecords.appId, appId))
      .orderBy(desc(appRecords.createdAt));

    const grouped: RecordsByCollection = {};
    for (const row of rows) {
      if (typeof row.data !== 'object' || row.data === null || Array.isArray(row.data)) continue;
      const list = (grouped[row.collectionKey] ??= []);
      list.push({
        id: row.id,
        data: row.data as Record<string, unknown>,
        createdAt:
          row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      });
    }
    return grouped;
  } catch (error) {
    logUnexpected('load-public-records', error);
    return {};
  }
}

export interface CreateRecordInput {
  ownerId: string;
  appId: string;
  versionId: string;
  collectionKey: string;
  data: Readonly<Record<string, unknown>>;
  now?: Date;
  requirePublishedVersion?: boolean;
}

export type RecordTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function insertRecordInTransaction(
  tx: RecordTransaction,
  input: CreateRecordInput,
): Promise<ActionResult<{ id: string }>> {
  const userRows = await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, input.ownerId))
    .for('update');
  if (!userRows[0]) return actionFail('NOT_FOUND');

  const appRows = await tx
    .select({
      id: apps.id,
      status: apps.status,
      publishedVersionId: apps.publishedVersionId,
    })
    .from(apps)
    .where(and(eq(apps.id, input.appId), eq(apps.ownerId, input.ownerId)))
    .for('update');
  const appRow = appRows[0];
  if (!appRow) return actionFail('NOT_FOUND');
  if (
    input.requirePublishedVersion &&
    (appRow.status !== 'published' || appRow.publishedVersionId !== input.versionId)
  ) {
    return actionFail('NOT_FOUND');
  }

  const versionRows = await tx
    .select({ id: appVersions.id })
    .from(appVersions)
    .where(and(eq(appVersions.id, input.versionId), eq(appVersions.appId, input.appId)))
    .limit(1);
  if (!versionRows[0]) return actionFail('NOT_FOUND');

  const appCountRows = await tx
    .select({ value: sql<number>`count(*)::int` })
    .from(appRecords)
    .where(eq(appRecords.appId, input.appId));
  if (Number(appCountRows[0]?.value ?? 0) >= MAX_RECORDS_PER_APP) {
    return actionFail('APP_QUOTA');
  }

  const accountCountRows = await tx
    .select({ value: sql<number>`count(*)::int` })
    .from(appRecords)
    .innerJoin(apps, eq(appRecords.appId, apps.id))
    .where(eq(apps.ownerId, input.ownerId));
  if (Number(accountCountRows[0]?.value ?? 0) >= MAX_RECORDS_PER_ACCOUNT) {
    return actionFail('ACCOUNT_QUOTA');
  }

  const id = newUuidV7();
  const now = input.now ?? new Date();
  await tx.insert(appRecords).values({
    id,
    appId: input.appId,
    versionId: input.versionId,
    collectionKey: input.collectionKey,
    data: { ...input.data },
    createdAt: now,
    updatedAt: now,
  });
  return actionOk({ id });
}

export async function createRecordWithQuota(
  input: CreateRecordInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    return await db.transaction((tx) => insertRecordInTransaction(tx, input));
  } catch (error) {
    logUnexpected('create-record', error);
    return actionFail('INTERNAL');
  }
}
