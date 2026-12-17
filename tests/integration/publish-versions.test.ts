import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { copy } from '@/lib/copy';
import { isUuid, newUuidV7 } from '@/lib/ids';
import {
  createApp,
  deleteApp,
  loadDraft,
  renameApp,
  saveDraft,
} from '@/modules/apps/server/apps';
import {
  getPublishedRuntime,
  listVersions,
  publishApp,
  restoreVersion,
  unpublishApp,
} from '@/modules/apps/server/publish';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('user-1', 'one@example.com');
  await insertTestUser('user-2', 'two@example.com');
});

async function createTemplateApp(ownerId = 'user-1', template = 'intake-klien'): Promise<string> {
  const created = await createApp(ownerId, template);
  expect(created.ok).toBe(true);
  if (!created.ok) throw new Error('create app failed');
  return created.data.id;
}

describe('versioned publishing', () => {
  it('publishes an immutable snapshot, keeps draft edits off public, and republishes as a new version', async () => {
    const appId = await createTemplateApp();
    const draft = await loadDraft('user-1', appId);
    if (!draft.ok) throw new Error('draft load failed');
    const firstDocument = {
      ...draft.data.document,
      pages: draft.data.document.pages.map((page, index) =>
        index === 0 ? { ...page, title: 'Versi Satu' } : page,
      ),
    };
    const saved = await saveDraft('user-1', appId, {
      document: firstDocument,
      expectedRevision: draft.data.draftRevision,
    });
    expect(saved.ok).toBe(true);

    const published = await publishApp('user-1', appId, { slug: 'intake-klien-demo' });
    expect(published.ok).toBe(true);
    if (!published.ok) return;
    expect(published.data.slug).toBe('intake-klien-demo');
    expect(published.data.version).toBe(1);
    expect(published.data.versionId).toMatch(UUID_V7);
    expect(isUuid(published.data.versionId)).toBe(true);

    const appRows = await sql<
      { status: string; slug: string; published_version_id: string; draft_revision: number }[]
    >`SELECT status, slug, published_version_id, draft_revision FROM apps WHERE id = ${appId}`;
    expect(appRows[0]).toMatchObject({
      status: 'published',
      slug: 'intake-klien-demo',
      published_version_id: published.data.versionId,
      draft_revision: 2,
    });
    const versionRows = await sql<{ version: number; document: unknown }[]>`
      SELECT version, document FROM app_versions WHERE app_id = ${appId} ORDER BY version
    `;
    expect(versionRows).toHaveLength(1);
    expect(versionRows[0]?.version).toBe(1);
    expect(versionRows[0]?.document).toEqual(firstDocument);

    const runtime = await getPublishedRuntime('intake-klien-demo');
    expect(runtime.ok).toBe(true);
    if (runtime.ok) {
      expect(runtime.data.appId).toBe(appId);
      expect(runtime.data.versionId).toBe(published.data.versionId);
      expect(runtime.data.version).toBe(1);
      expect(runtime.data.page.title).toBe('Versi Satu');
    }
    const secondPage = await getPublishedRuntime('intake-klien-demo', 'langkah-berikutnya');
    expect(secondPage.ok).toBe(true);
    if (secondPage.ok) expect(secondPage.data.page.title).toBe('Langkah Berikutnya');
    expect((await getPublishedRuntime('intake-klien-demo', 'tidak-ada')).ok).toBe(false);

    const editedDocument = {
      ...firstDocument,
      pages: firstDocument.pages.map((page, index) =>
        index === 0 ? { ...page, title: 'Draft Baru' } : page,
      ),
    };
    const edited = await saveDraft('user-1', appId, {
      document: editedDocument,
      expectedRevision: 2,
    });
    expect(edited.ok).toBe(true);
    const publicAfterEdit = await getPublishedRuntime('intake-klien-demo');
    expect(publicAfterEdit.ok).toBe(true);
    if (publicAfterEdit.ok) expect(publicAfterEdit.data.page.title).toBe('Versi Satu');

    const republished = await publishApp('user-1', appId, { slug: 'slug-baru' });
    expect(republished.ok).toBe(true);
    if (!republished.ok) return;
    expect(republished.data.slug).toBe('intake-klien-demo');
    expect(republished.data.version).toBe(2);
    expect(republished.data.versionId).not.toBe(published.data.versionId);

    const publicAfterRepublish = await getPublishedRuntime('intake-klien-demo');
    expect(publicAfterRepublish.ok).toBe(true);
    if (publicAfterRepublish.ok) {
      expect(publicAfterRepublish.data.page.title).toBe('Draft Baru');
      expect(publicAfterRepublish.data.version).toBe(2);
    }
    const publicByOldSlug = await getPublishedRuntime('slug-baru');
    expect(publicByOldSlug.ok).toBe(false);

    const versions = await listVersions('user-1', appId);
    expect(versions.ok).toBe(true);
    if (versions.ok) {
      expect(versions.data.versions.map((version) => version.version)).toEqual([2, 1]);
      expect(versions.data.versions.map((version) => version.isCurrent)).toEqual([true, false]);
      expect(versions.data.versions[0]?.pageCount).toBe(2);
      expect(versions.data.status).toBe('published');
    }
  });

  it('validates slug format, reserved values, global uniqueness, auto fallback, and ownership', async () => {
    const app1 = await createTemplateApp();
    const reserved = await publishApp('user-1', app1, { slug: 'studio' });
    expect(reserved).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { slug: copy.publish.slugReserved },
    });
    const badFormat = await publishApp('user-1', app1, { slug: 'Bad Slug' });
    expect(badFormat).toEqual({
      ok: false,
      code: 'VALIDATION',
      fieldErrors: { slug: copy.publish.slugInvalid },
    });
    const noVersions = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM app_versions WHERE app_id = ${app1}
    `;
    expect(noVersions[0]?.count).toBe(0);

    const first = await publishApp('user-1', app1, { slug: 'intake-klien-demo' });
    expect(first.ok).toBe(true);

    const app2 = await createTemplateApp();
    const taken = await publishApp('user-1', app2, { slug: 'intake-klien-demo' });
    expect(taken).toEqual({
      ok: false,
      code: 'SLUG_TAKEN',
      fieldErrors: { slug: copy.publish.slugTaken },
    });
    const app2Versions = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM app_versions WHERE app_id = ${app2}
    `;
    expect(app2Versions[0]?.count).toBe(0);

    const autoSlug = await publishApp('user-1', app2);
    expect(autoSlug.ok).toBe(true);
    if (autoSlug.ok) expect(autoSlug.data.slug).toBe('intake-klien');

    const fallbackId = await createTemplateApp();
    await renameApp('user-1', fallbackId, '!!!');
    const fallback = await publishApp('user-1', fallbackId);
    expect(fallback.ok).toBe(true);
    if (fallback.ok) expect(fallback.data.slug).toBe('app-2');

    const foreignPublish = await publishApp('user-2', app1, { slug: 'foreign-slug' });
    expect(foreignPublish).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await publishApp('user-1', 'not-a-uuid')).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('blocks publish when stored draft references are invalid without creating a version', async () => {
    const appId = await createTemplateApp();
    const draft = await loadDraft('user-1', appId);
    if (!draft.ok) throw new Error('draft load failed');
    const invalidDocument = { ...draft.data.document, collections: [] };
    const saved = await saveDraft('user-1', appId, {
      document: invalidDocument,
      expectedRevision: draft.data.draftRevision,
    });
    expect(saved.ok).toBe(true);

    const result = await publishApp('user-1', appId, { slug: 'tidak-valid' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('VALIDATION');
      expect(result.fieldErrors?.document).toBe(copy.validation.document.missingCollection);
    }
    const rows = await sql<{ status: string; slug: string | null; published_version_id: string | null }[]>`
      SELECT status, slug, published_version_id FROM apps WHERE id = ${appId}
    `;
    expect(rows[0]).toEqual({ status: 'draft', slug: null, published_version_id: null });
    const versions = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM app_versions WHERE app_id = ${appId}
    `;
    expect(versions[0]?.count).toBe(0);
  });

  it('restores versions into draft without changing public, unpublishes while retaining data, and frees slug on delete', async () => {
    const appId = await createTemplateApp();
    const v1 = await publishApp('user-1', appId, { slug: 'versi-app' });
    expect(v1.ok).toBe(true);
    if (!v1.ok) return;

    const draftBefore = await loadDraft('user-1', appId);
    if (!draftBefore.ok) throw new Error('draft load failed');
    const v2Document = {
      ...draftBefore.data.document,
      pages: draftBefore.data.document.pages.map((page, index) =>
        index === 0 ? { ...page, title: 'Versi Dua' } : page,
      ),
    };
    expect(
      (await saveDraft('user-1', appId, {
        document: v2Document,
        expectedRevision: draftBefore.data.draftRevision,
      })).ok,
    ).toBe(true);
    const v2 = await publishApp('user-1', appId);
    expect(v2.ok).toBe(true);
    if (!v2.ok) return;

    const draftAfterV2 = await loadDraft('user-1', appId);
    if (!draftAfterV2.ok) throw new Error('draft load failed');
    const draftEdit = {
      ...draftAfterV2.data.document,
      pages: draftAfterV2.data.document.pages.map((page, index) =>
        index === 0 ? { ...page, title: 'Draft Tiga' } : page,
      ),
    };
    expect(
      (await saveDraft('user-1', appId, {
        document: draftEdit,
        expectedRevision: draftAfterV2.data.draftRevision,
      })).ok,
    ).toBe(true);
    const revisionBeforeRestore = draftAfterV2.data.draftRevision + 1;

    const restored = await restoreVersion('user-1', appId, v1.data.versionId);
    expect(restored).toEqual({ ok: true, data: { draftRevision: revisionBeforeRestore + 1, version: 1 } });
    const draftAfterRestore = await loadDraft('user-1', appId);
    expect(draftAfterRestore.ok).toBe(true);
    if (draftAfterRestore.ok) {
      expect(draftAfterRestore.data.document.pages[0]?.title).toBe('Intake Klien');
      expect(draftAfterRestore.data.draftRevision).toBe(revisionBeforeRestore + 1);
    }
    const publicStillV2 = await getPublishedRuntime('versi-app');
    expect(publicStillV2.ok).toBe(true);
    if (publicStillV2.ok) expect(publicStillV2.data.page.title).toBe('Versi Dua');

    expect(await restoreVersion('user-2', appId, v1.data.versionId)).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await restoreVersion('user-1', appId, newUuidV7())).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });

    const recordId = newUuidV7();
    const now = new Date();
    await sql`
      INSERT INTO app_records (id, app_id, version_id, collection_key, data, created_at, updated_at)
      VALUES (${recordId}, ${appId}, ${v2.data.versionId}, 'intake_klien', ${JSON.stringify({ nama: 'Budi' })}::jsonb, ${now.toISOString()}::timestamptz, ${now.toISOString()}::timestamptz)
    `;

    const draftBeforeUnpublish = await loadDraft('user-1', appId);
    expect(await unpublishApp('user-1', appId)).toEqual({ ok: true, data: { status: 'draft' } });
    expect(await getPublishedRuntime('versi-app')).toEqual({ ok: false, code: 'NOT_FOUND' });
    const unpublishedRows = await sql<{ status: string; slug: string | null; published_version_id: string | null }[]>`
      SELECT status, slug, published_version_id FROM apps WHERE id = ${appId}
    `;
    expect(unpublishedRows[0]).toEqual({ status: 'draft', slug: 'versi-app', published_version_id: null });
    const versionsAfterUnpublish = await listVersions('user-1', appId);
    expect(versionsAfterUnpublish.ok).toBe(true);
    if (versionsAfterUnpublish.ok) {
      expect(versionsAfterUnpublish.data.status).toBe('draft');
      expect(versionsAfterUnpublish.data.versions).toHaveLength(2);
      expect(versionsAfterUnpublish.data.versions.every((version) => !version.isCurrent)).toBe(true);
    }
    const draftAfterUnpublish = await loadDraft('user-1', appId);
    expect(draftAfterUnpublish.ok).toBe(true);
    if (draftAfterUnpublish.ok && draftBeforeUnpublish.ok) {
      expect(draftAfterUnpublish.data.document).toEqual(draftBeforeUnpublish.data.document);
    }
    const recordsAfterUnpublish = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM app_records WHERE app_id = ${appId}
    `;
    expect(recordsAfterUnpublish[0]?.count).toBe(1);

    const republished = await publishApp('user-1', appId);
    expect(republished.ok).toBe(true);
    if (republished.ok) {
      expect(republished.data.version).toBe(3);
      expect(republished.data.slug).toBe('versi-app');
    }
    expect(await unpublishApp('user-2', appId)).toEqual({ ok: false, code: 'NOT_FOUND' });

    const deleted = await deleteApp('user-1', appId, 'Intake Klien');
    expect(deleted.ok).toBe(true);
    const duplicateApp = await createTemplateApp('user-2');
    const reused = await publishApp('user-2', duplicateApp, { slug: 'versi-app' });
    expect(reused.ok).toBe(true);
  });
});
