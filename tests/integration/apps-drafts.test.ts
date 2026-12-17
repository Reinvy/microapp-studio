import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { copy } from '@/lib/copy';
import { isUuid, newUuidV7 } from '@/lib/ids';
import { validateDocument } from '@/modules/apps/document';
import type { AppDocumentV1, Block } from '@/modules/apps/document';
import {
  createApp,
  deleteApp,
  getAppSettings,
  listApps,
  loadDraft,
  renameApp,
  saveDraft,
  setAppTheme,
} from '@/modules/apps/server/apps';
import { getTemplate } from '@/modules/templates/catalog';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('user-1', 'one@example.com');
  await insertTestUser('user-2', 'two@example.com');
});

describe('app creation and drafts', () => {
  it('creates an empty draft with the required defaults and UUIDv7 ID', async () => {
    const created = await createApp('user-1', null);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(isUuid(created.data.id)).toBe(true);
    expect(created.data.id).toMatch(UUID_V7);

    const draft = await loadDraft('user-1', created.data.id);
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;
    expect(draft.data.name).toBe('Aplikasi baru');
    expect(draft.data.status).toBe('draft');
    expect(draft.data.slug).toBeNull();
    expect(draft.data.publishedVersionId).toBeNull();
    expect(draft.data.draftRevision).toBe(1);
    expect(draft.data.document).toMatchObject({
      schemaVersion: 1,
      theme: 'lacquer',
      collections: [],
      pages: [
        {
          path: '',
          title: 'Halaman 1',
          width: 'narrow',
          blocks: [],
        },
      ],
    });
    expect(validateDocument(draft.data.document).ok).toBe(true);
  });

  it('copies a validated template document without mutating the template constant', async () => {
    const created = await createApp('user-1', 'intake-klien');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const draft = await loadDraft('user-1', created.data.id);
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;
    expect(draft.data.name).toBe('Intake Klien');
    expect(draft.data.document).toEqual(getTemplate('intake-klien')?.document);
    expect(draft.data.document.pages).toHaveLength(2);
    expect(draft.data.document.collections).toHaveLength(1);

    await setAppTheme('user-1', created.data.id, 'lacquer');
    const updated = await loadDraft('user-1', created.data.id);
    expect(updated.ok).toBe(true);
    if (updated.ok) expect(updated.data.document.theme).toBe('lacquer');
    expect(getTemplate('intake-klien')?.document.theme).toBe('paper');
  });

  it('rejects unknown template slugs and invalid owner users', async () => {
    const invalid = await createApp('user-1', 'tidak-ada');
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.code).toBe('VALIDATION');
    const count = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM apps`;
    expect(count[0]?.count).toBe(0);

    const missingUser = await createApp('user-missing', null);
    expect(missingUser.ok).toBe(false);
    if (!missingUser.ok) expect(missingUser.code).toBe('NOT_FOUND');
  });

  it('enforces the 50-app account limit and frees quota after delete', async () => {
    const createdIds: string[] = [];
    for (let index = 0; index < 50; index += 1) {
      const result = await createApp('user-1', null);
      expect(result.ok).toBe(true);
      if (result.ok) createdIds.push(result.data.id);
    }
    const overLimit = await createApp('user-1', null);
    expect(overLimit.ok).toBe(false);
    if (!overLimit.ok) expect(overLimit.code).toBe('APP_LIMIT');

    const otherUser = await createApp('user-2', null);
    expect(otherUser.ok).toBe(true);

    const firstId = createdIds[0];
    expect(firstId).toBeTruthy();
    if (!firstId) return;
    const removed = await deleteApp('user-1', firstId, 'Aplikasi baru');
    expect(removed.ok).toBe(true);

    const recreated = await createApp('user-1', null);
    expect(recreated.ok).toBe(true);
    const count = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM apps WHERE owner_id = 'user-1'
    `;
    expect(count[0]?.count).toBe(50);
  });

  it('renames apps with validation and without changing draft revision', async () => {
    const created = await createApp('user-1', null);
    if (!created.ok) throw new Error('create failed');
    const id = created.data.id;

    const invalidEmpty = await renameApp('user-1', id, '   ');
    expect(invalidEmpty.ok).toBe(false);
    if (!invalidEmpty.ok) expect(invalidEmpty.code).toBe('VALIDATION');
    const invalidLong = await renameApp('user-1', id, 'a'.repeat(81));
    expect(invalidLong.ok).toBe(false);

    const renamed = await renameApp('user-1', id, '  Nama Baru  ');
    expect(renamed).toEqual({ ok: true, data: { id, name: 'Nama Baru' } });
    const draft = await loadDraft('user-1', id);
    expect(draft.ok).toBe(true);
    if (draft.ok) {
      expect(draft.data.name).toBe('Nama Baru');
      expect(draft.data.draftRevision).toBe(1);
    }
  });

  it('changes the app theme in the draft document and increments revision', async () => {
    const created = await createApp('user-1', null);
    if (!created.ok) throw new Error('create failed');
    const id = created.data.id;

    const themeResult = await setAppTheme('user-1', id, 'moss');
    expect(themeResult.ok).toBe(true);
    if (themeResult.ok) {
      expect(themeResult.data.theme).toBe('moss');
      expect(themeResult.data.draftRevision).toBe(2);
      expect(themeResult.data.document.theme).toBe('moss');
    }
    const settings = await getAppSettings('user-1', id);
    expect(settings.ok).toBe(true);
    if (settings.ok) {
      expect(settings.data.theme).toBe('moss');
      expect(settings.data.draftRevision).toBe(2);
    }

    const invalid = await setAppTheme('user-1', id, 'system');
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.code).toBe('VALIDATION');
    const draft = await loadDraft('user-1', id);
    expect(draft.ok).toBe(true);
    if (draft.ok) {
      expect(draft.data.document.theme).toBe('moss');
      expect(draft.data.draftRevision).toBe(2);
    }
  });

  it('saves drafts with optimistic concurrency and allows dangling draft references', async () => {
    const created = await createApp('user-1', null);
    if (!created.ok) throw new Error('create failed');
    const id = created.data.id;
    const loaded = await loadDraft('user-1', id);
    if (!loaded.ok) throw new Error('load failed');

    const nextDocument: AppDocumentV1 = structuredClone(loaded.data.document);
    const firstPage = nextDocument.pages[0];
    if (!firstPage) throw new Error('no page');
    firstPage.title = 'Judul Baru';
    const formBlock: Block = {
      id: crypto.randomUUID(),
      type: 'form',
      collectionKey: 'belum_ada',
      submitLabel: 'Kirim',
      successTitle: 'Terima kasih',
      successText: 'Terkirim.',
    };
    firstPage.blocks.push(formBlock);
    expect(validateDocument(nextDocument).ok).toBe(true);

    const saved = await saveDraft('user-1', id, {
      document: nextDocument,
      expectedRevision: 1,
    });
    expect(saved.ok).toBe(true);
    if (saved.ok) expect(saved.data.draftRevision).toBe(2);

    const afterSave = await loadDraft('user-1', id);
    expect(afterSave.ok).toBe(true);
    if (afterSave.ok) {
      expect(afterSave.data.draftRevision).toBe(2);
      expect(afterSave.data.document.pages[0]?.title).toBe('Judul Baru');
    }

    const staleDocument = structuredClone(nextDocument);
    staleDocument.pages[0]!.title = 'Basi';
    const conflict = await saveDraft('user-1', id, {
      document: staleDocument,
      expectedRevision: 1,
    });
    expect(conflict).toEqual({ ok: false, code: 'CONFLICT' });
    const afterConflict = await loadDraft('user-1', id);
    expect(afterConflict.ok).toBe(true);
    if (afterConflict.ok) {
      expect(afterConflict.data.draftRevision).toBe(2);
      expect(afterConflict.data.document.pages[0]?.title).toBe('Judul Baru');
    }

    const invalid = await saveDraft('user-1', id, {
      document: { ...nextDocument, schemaVersion: 2 },
      expectedRevision: 2,
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.code).toBe('VALIDATION');
    const afterInvalid = await loadDraft('user-1', id);
    expect(afterInvalid.ok).toBe(true);
    if (afterInvalid.ok) expect(afterInvalid.data.draftRevision).toBe(2);

    const badRevision = await saveDraft('user-1', id, {
      document: nextDocument,
      expectedRevision: 0,
    });
    expect(badRevision.ok).toBe(false);
    if (!badRevision.ok) expect(badRevision.code).toBe('VALIDATION');
  });

  it('deletes apps only after typed-name confirmation and cascades versions and records', async () => {
    const created = await createApp('user-1', 'intake-klien');
    if (!created.ok) throw new Error('create failed');
    const id = created.data.id;
    const versionId = newUuidV7();
    const recordId = newUuidV7();
    const document = getTemplate('intake-klien')?.document;
    await sql`
      INSERT INTO app_versions (id, app_id, version, document)
      VALUES (${versionId}, ${id}, 0, ${JSON.stringify(document)}::jsonb)
    `;
    await sql`
      INSERT INTO app_records (id, app_id, version_id, collection_key, data)
      VALUES (${recordId}, ${id}, ${versionId}, 'intake_klien', '{}'::jsonb)
    `;

    const mismatch = await deleteApp('user-1', id, 'Nama Salah');
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) {
      expect(mismatch.code).toBe('VALIDATION');
      expect(mismatch.fieldErrors?.confirmName).toBe(copy.appSettings.deleteMismatch);
    }
    const countsBefore = await sql<{ apps: number; versions: number; records: number }[]>`
      SELECT
        (SELECT count(*)::int FROM apps) AS apps,
        (SELECT count(*)::int FROM app_versions) AS versions,
        (SELECT count(*)::int FROM app_records) AS records
    `;
    expect(countsBefore[0]).toEqual({ apps: 1, versions: 1, records: 1 });

    const deleted = await deleteApp('user-1', id, '  Intake Klien ');
    expect(deleted).toEqual({ ok: true, data: null });
    const countsAfter = await sql<{ apps: number; versions: number; records: number }[]>`
      SELECT
        (SELECT count(*)::int FROM apps) AS apps,
        (SELECT count(*)::int FROM app_versions) AS versions,
        (SELECT count(*)::int FROM app_records) AS records
    `;
    expect(countsAfter[0]).toEqual({ apps: 0, versions: 0, records: 0 });
  });

  it('lists owned apps ordered by updated_at desc with theme and record counts', async () => {
    const first = await createApp('user-1', null);
    if (!first.ok) throw new Error('create failed');
    const second = await createApp('user-1', 'survei-umpan-balik');
    if (!second.ok) throw new Error('create failed');
    await renameApp('user-1', first.data.id, 'Aplikasi Pertama');
    await setAppTheme('user-1', first.data.id, 'paper');
    await sql`UPDATE apps SET updated_at = '2026-01-02T00:00:00.000Z' WHERE id = ${first.data.id}`;
    await sql`UPDATE apps SET updated_at = '2026-01-01T00:00:00.000Z' WHERE id = ${second.data.id}`;

    const versionId = newUuidV7();
    const recordId = newUuidV7();
    await sql`
      INSERT INTO app_versions (id, app_id, version, document)
      VALUES (${versionId}, ${first.data.id}, 0, '{}'::jsonb)
    `;
    await sql`
      INSERT INTO app_records (id, app_id, version_id, collection_key, data)
      VALUES (${recordId}, ${first.data.id}, ${versionId}, 'koleksi', '{}'::jsonb)
    `;

    const listed = await listApps('user-1');
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.data.map((item) => item.id)).toEqual([first.data.id, second.data.id]);
    expect(listed.data[0]).toMatchObject({
      id: first.data.id,
      name: 'Aplikasi Pertama',
      status: 'draft',
      theme: 'paper',
      recordCount: 1,
      slug: null,
    });
    const other = await listApps('user-2');
    expect(other.ok).toBe(true);
    if (other.ok) expect(other.data).toEqual([]);
  });

  it('returns NOT_FOUND for malformed and missing app IDs', async () => {
    expect(await loadDraft('user-1', 'not-a-uuid')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await loadDraft('user-1', '00000000-0000-4000-8000-000000000000')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await getAppSettings('user-1', 'not-a-uuid')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await renameApp('user-1', 'not-a-uuid', 'Nama')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await setAppTheme('user-1', 'not-a-uuid', 'paper')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(
      await saveDraft('user-1', 'not-a-uuid', {
        document: { schemaVersion: 1 },
        expectedRevision: 1,
      }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await deleteApp('user-1', 'not-a-uuid', 'Nama')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
  });
});
