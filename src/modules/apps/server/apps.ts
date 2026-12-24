import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { appRecords, apps, user } from '@/db/schema';
import { actionFail, actionOk, type ActionIssueItem, type ActionResult } from '@/lib/errors';
import { copy } from '@/lib/copy';
import { isUuid, newUuidV7 } from '@/lib/ids';
import { getLogger } from '@/lib/logger';
import { sanitizeError } from '@/lib/security';
import { DEFAULT_APP_THEME, parseAppTheme, type AppTheme } from '@/modules/accounts/theme';
import { getTemplate, isTemplateSlug } from '@/modules/templates/catalog';
import { validateDocument } from '../document';
import type { AppDocumentV2 } from '../document';
import { DEFAULT_APP_NAME, createEmptyDocument } from '../factories';

export const MAX_APPS_PER_ACCOUNT = 50;

export interface AppListItem {
  id: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  theme: AppTheme;
  recordCount: number;
  pageCount: number;
  componentCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DraftData {
  id: string;
  name: string;
  slug: string | null;
  status: 'draft' | 'published';
  document: AppDocumentV2;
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
  document: AppDocumentV2;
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

function countTreeItems(value: unknown): number {
  if (!Array.isArray(value)) return 0;
  let total = 0;
  for (const item of value) {
    total += 1;
    if (typeof item === 'object' && item !== null && 'children' in item) {
      total += countTreeItems((item as { children?: unknown }).children);
    }
  }
  return total;
}

function summarizeDraftDocument(raw: unknown): {
  theme: AppTheme;
  pageCount: number;
  componentCount: number;
} {
  const parsed = validateDocument(raw);
  if (parsed.ok) {
    return {
      theme: parseAppTheme(parsed.document.theme) ?? DEFAULT_APP_THEME,
      pageCount: parsed.document.pages.length,
      componentCount: parsed.document.pages.reduce(
        (sum, page) => sum + countTreeItems(page.nodes),
        0,
      ),
    };
  }
  if (typeof raw === 'object' && raw !== null) {
    const record = raw as { theme?: unknown; pages?: unknown };
    const pages = Array.isArray(record.pages) ? record.pages : [];
    const rawTheme = typeof record.theme === 'string' ? record.theme : null;
    const componentCount = pages.reduce<number>((sum, page) => {
      if (typeof page !== 'object' || page === null) return sum;
      const candidate = page as { nodes?: unknown; blocks?: unknown };
      return sum + Math.max(countTreeItems(candidate.nodes), countTreeItems(candidate.blocks));
    }, 0);
    return {
      theme: parseAppTheme(rawTheme) ?? DEFAULT_APP_THEME,
      pageCount: pages.length,
      componentCount,
    };
  }
  return { theme: DEFAULT_APP_THEME, pageCount: 0, componentCount: 0 };
}

function toDocumentIssues(issues: readonly ActionIssueItem[], max: number): ActionIssueItem[] {
  return issues.slice(0, max).map((issue) => ({ ...issue }));
}

export async function listApps(ownerId: string): Promise<ActionResult<AppListItem[]>> {
  try {
    const rows = await db
      .select({
        id: apps.id,
        name: apps.name,
        slug: apps.slug,
        status: apps.status,
        draftDocument: apps.draftDocument,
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
      rows.map((row) => {
        const summary = summarizeDraftDocument(row.draftDocument);
        return {
          id: row.id,
          name: row.name,
          slug: row.slug,
          status: normalizeStatus(row.status),
          theme: summary.theme,
          recordCount: Number(row.recordCount ?? 0),
          pageCount: summary.pageCount,
          componentCount: summary.componentCount,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        };
      }),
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
  let document: AppDocumentV2;

  if (templateSlug !== null) {
    if (!isTemplateSlug(templateSlug)) {
      return actionFail('VALIDATION', { template: copy.validation.document.invalidValue });
    }
    const template = getTemplate(templateSlug);
    if (!template) {
      return actionFail('VALIDATION', { template: copy.validation.document.invalidValue });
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
      theme: parseAppTheme(parsed.document.theme) ?? DEFAULT_APP_THEME,
      document: parsed.document,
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
  expectedRevision?: number,
): Promise<ActionResult<{ theme: AppTheme; draftRevision: number; document: AppDocumentV2 }>> {
  if (!validAppId(appId)) return actionFail('NOT_FOUND');
  const theme = parseAppTheme(rawTheme);
  if (!theme) {
    return actionFail('VALIDATION', { theme: copy.validation.document.invalidValue });
  }
  if (
    expectedRevision !== undefined &&
    (!Number.isInteger(expectedRevision) || expectedRevision < 1)
  ) {
    return actionFail('VALIDATION', {
      expectedRevision: copy.validation.document.invalidValue,
    });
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
      if (expectedRevision !== undefined && row.draftRevision !== expectedRevision) {
        return actionFail('CONFLICT');
      }

      const parsed = validateDocument(row.draftDocument);
      if (!parsed.ok) return actionFail('INTERNAL');
      const updatedDocument: AppDocumentV2 = { ...parsed.document, theme };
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
  input: { document: unknown; expectedRevision: number; name?: string },
): Promise<ActionResult<{ document: AppDocumentV2; draftRevision: number }>> {
  if (!validAppId(appId)) return actionFail('NOT_FOUND');
  if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
    return actionFail('VALIDATION', {
      expectedRevision: copy.validation.document.invalidValue,
    });
  }
  let trimmedName: string | undefined;
  if (input.name !== undefined) {
    trimmedName = typeof input.name === 'string' ? input.name.trim() : '';
    if (trimmedName.length === 0 || trimmedName.length > 80) {
      return actionFail('VALIDATION', { name: copy.appSettings.nameInvalid });
    }
  }

  const parsed = validateDocument(input.document);
  if (!parsed.ok) {
    return actionFail(
      'VALIDATION',
      {
        document: parsed.issues[0]?.message ?? copy.validation.document.invalid,
      },
      toDocumentIssues(parsed.issues, 50),
    );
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
          ...(trimmedName !== undefined ? { name: trimmedName } : {}),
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
