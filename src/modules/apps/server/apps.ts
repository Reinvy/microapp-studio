import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { appRecords, apps, user } from '@/db/schema';
import { actionFail, actionOk, type ActionResult } from '@/lib/errors';
import { copy } from '@/lib/copy';
import { isUuid, newUuidV7 } from '@/lib/ids';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { parseAppTheme, type AppTheme } from '@/modules/accounts/theme';
import { getTemplate, isTemplateSlug } from '@/modules/templates/catalog';
import { validateDocument } from '../document';
import type { AppDocumentV1 } from '../document';
import { DEFAULT_APP_NAME, createEmptyDocument } from '../factories';

export const MAX_APPS_PER_ACCOUNT = 50;

export interface AppListItem {
  id: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  theme: AppTheme;
  recordCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DraftData {
  id: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  document: AppDocumentV1;
  draftRevision: number;
  publishedVersionId: string | null;
  updatedAt: Date;
}

export interface AppSettingsData {
  id: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  theme: AppTheme;
  draftRevision: number;
  publishedVersionId: string | null;
}

function logUnexpected(action: string, error: unknown): void {
  getLogger().error({ err: sanitizeError(error), action }, 'app service failed');
}

function normalizeStatus(value: string): 'draft' | 'published' {
  return value === 'published' ? 'published' : 'draft';
}

function validAppId(appId: string): boolean {
  return typeof appId === 'string' && isUuid(appId);
}

export async function listApps(ownerId: string): Promise<ActionResult<AppListItem[]>> {
  try {
    const rows = await db
      .select({
        id: apps.id,
        name: apps.name,
        slug: apps.slug,
        status: apps.status,
        theme: sql<string>`${apps.draftDocument} ->> 'theme'`,
        recordCount: sql<number>`count(${appRecords.id})::int`,
        createdAt: apps.createdAt,
        updatedAt: apps.updatedAt,
      })
      .from(apps)
      .leftJoin(appRecords, eq(appRecords.appId, apps.id))
      .where(eq(apps.ownerId, ownerId))
      .groupBy(apps.id)
      .orderBy(desc(apps.updatedAt))
      .limit(MAX_APPS_PER_ACCOUNT + 1);

    return actionOk(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        status: normalizeStatus(row.status),
        theme: parseAppTheme(row.theme) ?? 'lacquer',
        recordCount: Number(row.recordCount ?? 0),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
    );
  } catch (error) {
    logUnexpected('list-apps', error);
    return actionFail('INTERNAL');
  }
}

export async function createApp(
  ownerId: string,
  templateSlug: string | null,
): Promise<ActionResult<{ id: string }>> {
  let name = DEFAULT_APP_NAME;
  let document: AppDocumentV1;

  if (templateSlug !== null) {
    if (!isTemplateSlug(templateSlug)) {
      return actionFail('VALIDATION', { template: copy.templates.metaDescription });
    }
    const template = getTemplate(templateSlug);
    if (!template) {
      return actionFail('VALIDATION', { template: copy.templates.metaDescription });
    }
    const cloned = structuredClone(template.document);
    const parsed = validateDocument(cloned);
    if (!parsed.ok) return actionFail('INTERNAL');
    name = template.name;
    document = parsed.document;
  } else {
    document = createEmptyDocument();
  }

  try {
    const result = await db.transaction(async (tx) => {
      const lockedUser = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, ownerId))
        .for('update');
      if (lockedUser.length === 0) return actionFail('NOT_FOUND');

      const countRows = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(apps)
        .where(eq(apps.ownerId, ownerId));
      if ((countRows[0]?.value ?? 0) >= MAX_APPS_PER_ACCOUNT) {
        return actionFail('APP_LIMIT');
      }

      const id = newUuidV7();
      const now = new Date();
      await tx.insert(apps).values({
        id,
        ownerId,
        name,
        slug: null,
        status: 'draft',
        draftDocument: document,
        draftRevision: 1,
        publishedVersionId: null,
        createdAt: now,
        updatedAt: now,
      });
      return actionOk({ id });
    });
    return result;
  } catch (error) {
    logUnexpected('create-app', error);
    return actionFail('INTERNAL');
  }
}

export async function loadDraft(
  ownerId: string,
  appId: string,
): Promise<ActionResult<DraftData>> {
  if (!validAppId(appId)) return actionFail('NOT_FOUND');
  try {
    const rows = await db
      .select({
        id: apps.id,
        name: apps.name,
        slug: apps.slug,
        status: apps.status,
        draftDocument: apps.draftDocument,
        draftRevision: apps.draftRevision,
        publishedVersionId: apps.publishedVersionId,
        updatedAt: apps.updatedAt,
      })
      .from(apps)
      .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
      .limit(1);
    const row = rows[0];
    if (!row) return actionFail('NOT_FOUND');

    const parsed = validateDocument(row.draftDocument);
    if (!parsed.ok) return actionFail('INTERNAL');

    return actionOk({
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: normalizeStatus(row.status),
      document: parsed.document,
      draftRevision: row.draftRevision,
      publishedVersionId: row.publishedVersionId,
      updatedAt: row.updatedAt,
    });
  } catch (error) {
    logUnexpected('load-draft', error);
    return actionFail('INTERNAL');
  }
}

export async function getAppSettings(
  ownerId: string,
  appId: string,
): Promise<ActionResult<AppSettingsData>> {
  if (!validAppId(appId)) return actionFail('NOT_FOUND');
  try {
    const rows = await db
      .select({
        id: apps.id,
        name: apps.name,
        slug: apps.slug,
        status: apps.status,
        draftDocument: apps.draftDocument,
        draftRevision: apps.draftRevision,
        publishedVersionId: apps.publishedVersionId,
      })
      .from(apps)
      .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
      .limit(1);
    const row = rows[0];
    if (!row) return actionFail('NOT_FOUND');

    const parsed = validateDocument(row.draftDocument);
    if (!parsed.ok) return actionFail('INTERNAL');

    return actionOk({
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: normalizeStatus(row.status),
      theme: parseAppTheme(parsed.document.theme) ?? 'lacquer',
      draftRevision: row.draftRevision,
      publishedVersionId: row.publishedVersionId,
    });
  } catch (error) {
    logUnexpected('get-app-settings', error);
    return actionFail('INTERNAL');
  }
}

export async function renameApp(
  ownerId: string,
  appId: string,
  rawName: string,
): Promise<ActionResult<{ id: string; name: string }>> {
  if (!validAppId(appId)) return actionFail('NOT_FOUND');
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (name.length === 0 || name.length > 80) {
    return actionFail('VALIDATION', { name: copy.appSettings.nameInvalid });
  }
  try {
    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: apps.id })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      if (rows.length === 0) return actionFail('NOT_FOUND');

      await tx
        .update(apps)
        .set({ name, updatedAt: new Date() })
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)));
      return actionOk({ id: appId, name });
    });
    return result;
  } catch (error) {
    logUnexpected('rename-app', error);
    return actionFail('INTERNAL');
  }
}

export async function setAppTheme(
  ownerId: string,
  appId: string,
  rawTheme: string,
): Promise<ActionResult<{ theme: AppTheme; draftRevision: number; document: AppDocumentV1 }>> {
  if (!validAppId(appId)) return actionFail('NOT_FOUND');
  const theme = parseAppTheme(rawTheme);
  if (!theme) {
    return actionFail('VALIDATION', { theme: copy.validation.document.invalidValue });
  }
  try {
    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          id: apps.id,
          draftDocument: apps.draftDocument,
          draftRevision: apps.draftRevision,
        })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      const row = rows[0];
      if (!row) return actionFail('NOT_FOUND');

      const parsed = validateDocument(row.draftDocument);
      if (!parsed.ok) return actionFail('INTERNAL');
      const updatedDocument: AppDocumentV1 = { ...parsed.document, theme };
      const nextRevision = row.draftRevision + 1;
      await tx
        .update(apps)
        .set({
          draftDocument: updatedDocument,
          draftRevision: nextRevision,
          updatedAt: new Date(),
        })
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)));
      return actionOk({ theme, draftRevision: nextRevision, document: updatedDocument });
    });
    return result;
  } catch (error) {
    logUnexpected('set-app-theme', error);
    return actionFail('INTERNAL');
  }
}

export async function saveDraft(
  ownerId: string,
  appId: string,
  input: { document: unknown; expectedRevision: number },
): Promise<ActionResult<{ document: AppDocumentV1; draftRevision: number }>> {
  if (!validAppId(appId)) return actionFail('NOT_FOUND');
  if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
    return actionFail('VALIDATION', {
      expectedRevision: copy.validation.document.invalidValue,
    });
  }
  const parsed = validateDocument(input.document);
  if (!parsed.ok) {
    return actionFail('VALIDATION', {
      document: parsed.issues[0]?.message ?? copy.validation.document.invalid,
    });
  }

  try {
    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          id: apps.id,
          draftRevision: apps.draftRevision,
        })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      const row = rows[0];
      if (!row) return actionFail('NOT_FOUND');
      if (row.draftRevision !== input.expectedRevision) return actionFail('CONFLICT');

      const nextRevision = row.draftRevision + 1;
      await tx
        .update(apps)
        .set({
          draftDocument: parsed.document,
          draftRevision: nextRevision,
          updatedAt: new Date(),
        })
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)));
      return actionOk({ document: parsed.document, draftRevision: nextRevision });
    });
    return result;
  } catch (error) {
    logUnexpected('save-draft', error);
    return actionFail('INTERNAL');
  }
}

export async function deleteApp(
  ownerId: string,
  appId: string,
  rawTypedName: string,
): Promise<ActionResult<null>> {
  if (!validAppId(appId)) return actionFail('NOT_FOUND');
  try {
    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: apps.id, name: apps.name })
        .from(apps)
        .where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)))
        .for('update');
      const row = rows[0];
      if (!row) return actionFail('NOT_FOUND');
      const typed = typeof rawTypedName === 'string' ? rawTypedName.trim() : '';
      if (typed !== row.name) {
        return actionFail('VALIDATION', { confirmName: copy.appSettings.deleteMismatch });
      }
      await tx.delete(apps).where(and(eq(apps.id, appId), eq(apps.ownerId, ownerId)));
      return actionOk(null);
    });
    return result;
  } catch (error) {
    logUnexpected('delete-app', error);
    return actionFail('INTERNAL');
  }
}
