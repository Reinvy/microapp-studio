import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { cache } from 'react';
import { db } from '@/db/client';
import { appVersions, apps } from '@/db/schema';
import { actionFail, actionOk, type ActionIssueItem, type ActionResult } from '@/lib/errors';
import { copy } from '@/lib/copy';
import { isUuid, newUuidV7 } from '@/lib/ids';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { validateDocument, validateForPublish } from '../document';
import type { AppDocumentV2, PageV2 } from '../document';
import { uniqueSlugCandidate, validateSlug } from '../slug';

function logUnexpected(action: string, error: unknown): void {
  getLogger().error({ err: sanitizeError(error), action }, 'publish service failed');
}

function hasPgErrorCode(error: unknown, code: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: unknown; cause?: unknown };
  if (candidate.code === code) return true;
  return candidate.cause !== undefined && hasPgErrorCode(candidate.cause, code);
}

function normalizeStatus(value: string): 'draft' | 'published' {
  return value === 'published' ? 'published' : 'draft';
}

function mapIssues(issues: readonly ActionIssueItem[], max: number): ActionIssueItem[] {
  return issues.slice(0, max).map((issue) => ({ ...issue }));
}

export interface PublishAppData {
  slug: string;
  version: number;
  versionId: string;
}

export interface PublishAppOptions {
  slug?: string | null;
  expectedRevision?: number;
}

export async function publishApp(
  ownerId: string,
  appId: string,
  options: PublishAppOptions = {},
): Promise<ActionResult<PublishAppData>> {
  if (!isUuid(appId)) return actionFail('NOT_FOUND');
  if (
    options.expectedRevision !== undefined &&
    (!Number.isInteger(options.expectedRevision) || options.expectedRevision < 1)
  ) {
    return actionFail('VALIDATION', {
      expectedRevision: copy.validation.document.invalidValue,
    });
  }
  try {
    return await db.transaction(async (tx) => {
      const appRows = await tx
        .select({
          id: apps.id,
          name: apps.name,
          slug: apps.slug,
          draftDocument: apps.draftDocument,
          draftRevision: apps.draftRevision,
        })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      const appRow = appRows[0];
      if (!appRow) return actionFail('NOT_FOUND');

      if (
        options.expectedRevision !== undefined &&
        appRow.draftRevision !== options.expectedRevision
      ) {
        return actionFail('CONFLICT');
      }

      const parsed = validateDocument(appRow.draftDocument);
      if (!parsed.ok) {
        return actionFail(
          'VALIDATION',
          { document: parsed.issues[0]?.message ?? copy.publish.validationError },
          mapIssues(parsed.issues, 80),
        );
      }

      const publishable = validateForPublish(parsed.document);
      if (!publishable.ok) {
        return actionFail(
          'VALIDATION',
          { document: publishable.issues[0]?.message ?? copy.publish.validationError },
          mapIssues(publishable.issues, 80),
        );
      }

      let slug = appRow.slug;
      if (slug === null) {
        const requested = typeof options.slug === 'string' ? options.slug.trim() : '';
        if (requested.length > 0) {
          const validation = validateSlug(requested);
          if (!validation.ok) {
            return actionFail('VALIDATION', {
              slug:
                validation.reason === 'reserved'
                  ? copy.publish.slugReserved
                  : copy.publish.slugInvalid,
            });
          }
          const existing = await tx
            .select({ id: apps.id })
            .from(apps)
            .where(eq(apps.slug, requested))
            .limit(1);
          if (existing.length > 0) {
            return actionFail('SLUG_TAKEN', { slug: copy.publish.slugTaken });
          }
          slug = requested;
        } else {
          const takenRows = await tx
            .select({ slug: apps.slug })
            .from(apps)
            .where(sql`${apps.slug} is not null`);
          const taken = new Set(
            takenRows
              .map((row) => row.slug)
              .filter((value): value is string => typeof value === 'string'),
          );
          slug = uniqueSlugCandidate(appRow.name, taken);
        }
      }

      const versionRows = await tx
        .select({ value: sql<number>`coalesce(max(${appVersions.version}), 0)::int` })
        .from(appVersions)
        .where(and(eq(appVersions.appId, appRow.id), gt(appVersions.version, 0)));
      const version = Number(versionRows[0]?.value ?? 0) + 1;
      const versionId = newUuidV7();
      const now = new Date();

      await tx.insert(appVersions).values({
        id: versionId,
        appId: appRow.id,
        version,
        document: publishable.document,
        createdAt: now,
      });
      await tx
        .update(apps)
        .set({
          slug,
          status: 'published',
          publishedVersionId: versionId,
          updatedAt: now,
        })
        .where(and(eq(apps.id, appRow.id), eq(apps.ownerId, ownerId)));

      return actionOk({ slug, version, versionId });
    });
  } catch (error) {
    if (hasPgErrorCode(error, '23505')) {
      return actionFail('SLUG_TAKEN', { slug: copy.publish.slugTaken });
    }
    logUnexpected('publish-app', error);
    return actionFail('INTERNAL');
  }
}

export interface AppVersionListItem {
  id: string;
  version: number;
  pageCount: number;
  createdAt: Date;
  isCurrent: boolean;
}

export interface VersionsData {
  appId: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  publishedVersionId: string | null;
  versions: AppVersionListItem[];
}

export async function listVersions(
  ownerId: string,
  appId: string,
): Promise<ActionResult<VersionsData>> {
  if (!isUuid(appId)) return actionFail('NOT_FOUND');
  try {
    const appRows = await db
      .select({
        id: apps.id,
        name: apps.name,
        slug: apps.slug,
        status: apps.status,
        publishedVersionId: apps.publishedVersionId,
      })
      .from(apps)
      .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
      .limit(1);
    const appRow = appRows[0];
    if (!appRow) return actionFail('NOT_FOUND');

    const status = normalizeStatus(appRow.status);
    const versionRows = await db
      .select({
        id: appVersions.id,
        version: appVersions.version,
        pageCount: sql<number>`coalesce(jsonb_array_length(${appVersions.document} -> 'pages'), 0)::int`,
        createdAt: appVersions.createdAt,
      })
      .from(appVersions)
      .where(and(eq(appVersions.appId, appId), gt(appVersions.version, 0)))
      .orderBy(desc(appVersions.version));

    return actionOk({
      appId: appRow.id,
      name: appRow.name,
      slug: appRow.slug,
      status,
      publishedVersionId: appRow.publishedVersionId,
      versions: versionRows.map((row) => ({
        id: row.id,
        version: row.version,
        pageCount: Number(row.pageCount ?? 0),
        createdAt: row.createdAt,
        isCurrent: status === 'published' && appRow.publishedVersionId === row.id,
      })),
    });
  } catch (error) {
    logUnexpected('list-versions', error);
    return actionFail('INTERNAL');
  }
}

export async function restoreVersion(
  ownerId: string,
  appId: string,
  versionId: string,
): Promise<ActionResult<{ draftRevision: number; version: number }>> {
  if (!isUuid(appId) || !isUuid(versionId)) return actionFail('NOT_FOUND');
  try {
    return await db.transaction(async (tx) => {
      const appRows = await tx
        .select({ id: apps.id, draftRevision: apps.draftRevision })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      const appRow = appRows[0];
      if (!appRow) return actionFail('NOT_FOUND');

      const versionRows = await tx
        .select({ id: appVersions.id, version: appVersions.version, document: appVersions.document })
        .from(appVersions)
        .where(
          and(
            eq(appVersions.id, versionId),
            eq(appVersions.appId, appId),
            gt(appVersions.version, 0),
          ),
        )
        .limit(1);
      const versionRow = versionRows[0];
      if (!versionRow) return actionFail('NOT_FOUND');

      const parsed = validateDocument(versionRow.document);
      if (!parsed.ok) return actionFail('INTERNAL');

      const draftRevision = appRow.draftRevision + 1;
      await tx
        .update(apps)
        .set({
          draftDocument: parsed.document,
          draftRevision,
          updatedAt: new Date(),
        })
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)));
      return actionOk({ draftRevision, version: versionRow.version });
    });
  } catch (error) {
    logUnexpected('restore-version', error);
    return actionFail('INTERNAL');
  }
}

export async function unpublishApp(
  ownerId: string,
  appId: string,
): Promise<ActionResult<{ status: 'draft' }>> {
  if (!isUuid(appId)) return actionFail('NOT_FOUND');
  try {
    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: apps.id })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      if (!rows[0]) return actionFail('NOT_FOUND');
      await tx
        .update(apps)
        .set({ status: 'draft', publishedVersionId: null, updatedAt: new Date() })
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)));
      return actionOk({ status: 'draft' as const });
    });
    return result;
  } catch (error) {
    logUnexpected('unpublish-app', error);
    return actionFail('INTERNAL');
  }
}

export interface PublishedRuntimeData {
  appId: string;
  slug: string;
  versionId: string;
  version: number;
  publishedAt: Date;
  document: AppDocumentV2;
  page: PageV2;
}

export const getPublishedRuntime = cache(async (
  slug: string,
  pagePath?: string | null,
): Promise<ActionResult<PublishedRuntimeData>> => {
  if (typeof slug !== 'string' || slug.length === 0) return actionFail('NOT_FOUND');
  try {
    const rows = await db
      .select({
        appId: apps.id,
        slug: apps.slug,
        versionId: appVersions.id,
        version: appVersions.version,
        publishedAt: appVersions.createdAt,
        document: appVersions.document,
      })
      .from(apps)
      .innerJoin(
        appVersions,
        and(
          eq(appVersions.id, apps.publishedVersionId),
          eq(appVersions.appId, apps.id),
        ),
      )
      .where(and(eq(apps.slug, slug), eq(apps.status, 'published')))
      .limit(1);
    const row = rows[0];
    if (!row || typeof row.slug !== 'string') return actionFail('NOT_FOUND');

    const parsed = validateDocument(row.document);
    if (!parsed.ok) return actionFail('NOT_FOUND');

    const page =
      pagePath === undefined || pagePath === null
        ? (parsed.document.pages.find((candidate) => candidate.path === '') ??
          parsed.document.pages[0])
        : parsed.document.pages.find((candidate) => candidate.path === pagePath);
    if (!page) return actionFail('NOT_FOUND');

    return actionOk({
      appId: row.appId,
      slug: row.slug,
      versionId: row.versionId,
      version: row.version,
      publishedAt: row.publishedAt,
      document: parsed.document,
      page,
    });
  } catch (error) {
    logUnexpected('published-runtime', error);
    return actionFail('INTERNAL');
  }
});
