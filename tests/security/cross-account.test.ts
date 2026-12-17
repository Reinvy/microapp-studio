import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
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
import {
  listVersions,
  publishApp,
  restoreVersion,
  unpublishApp,
} from '@/modules/apps/server/publish';
import {
  createManualRecord,
  deleteManualRecord,
  getRecordManagementContext,
  listCollectionRecords,
  updateManualRecord,
} from '@/modules/records/server/data';
import { openCsvExport } from '@/modules/records/server/export';
import { deleteAccount, loadStudioThemePreference, setStudioThemePreference, updateAccountProfile } from '@/modules/accounts/server/accounts';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('user-1', 'owner@example.test', 'Pemilik');
  await insertTestUser('user-2', 'other@example.test', 'Lain');
});

describe('cross-account isolation across services and routes', () => {
  it('denies foreign app, publish, record, and export operations with ownerId enforced', async () => {
    const created = await createApp('user-1', 'intake-klien');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const appId = created.data.id;

    const loaded = await loadDraft('user-1', appId);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const document = loaded.data.document;

    expect(await listApps('user-2')).toEqual({ ok: true, data: [] });
    expect(await loadDraft('user-2', appId)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await getAppSettings('user-2', appId)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await renameApp('user-2', appId, 'Hijack')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await setAppTheme('user-2', appId, 'moss')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(
      await saveDraft('user-2', appId, {
        document: { ...document, theme: 'moss' },
        expectedRevision: loaded.data.draftRevision,
      }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await deleteApp('user-2', appId, 'Intake Klien')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });

    const published = await publishApp('user-1', appId, { slug: 'cross-account-app' });
    expect(published.ok).toBe(true);
    if (!published.ok) return;
    const versionId = published.data.versionId;
    const record = await createManualRecord('user-1', appId, 'intake_klien', {
      nama: 'Rahasia Pemilik',
      email: 'private@example.test',
      jenis_layanan: 'Situs web',
    });
    expect(record.ok).toBe(true);
    if (!record.ok) return;

    expect(await publishApp('user-2', appId, { slug: 'hijack-slug' })).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await listVersions('user-2', appId)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await restoreVersion('user-2', appId, versionId)).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await unpublishApp('user-2', appId)).toEqual({ ok: false, code: 'NOT_FOUND' });

    expect(await getRecordManagementContext('user-2', appId)).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(
      await listCollectionRecords('user-2', appId, { collectionKey: 'intake_klien' }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(
      await createManualRecord('user-2', appId, 'intake_klien', {
        nama: 'Rekaman Palsu',
        email: 'fake@example.test',
        jenis_layanan: 'Situs web',
      }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(
      await updateManualRecord('user-2', appId, record.data.id, 'intake_klien', {
        nama: 'Diubah',
        email: 'changed@example.test',
        jenis_layanan: 'Situs web',
      }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await deleteManualRecord('user-2', appId, record.data.id)).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await openCsvExport('user-2', appId, 'intake_klien')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });

    const ownerDraft = await loadDraft('user-1', appId);
    expect(ownerDraft.ok).toBe(true);
    if (ownerDraft.ok) {
      expect(ownerDraft.data.name).toBe('Intake Klien');
      expect(ownerDraft.data.document.theme).toBe('paper');
    }
    const ownerRecords = await listCollectionRecords('user-1', appId, {
      collectionKey: 'intake_klien',
    });
    expect(ownerRecords.ok).toBe(true);
    if (ownerRecords.ok) {
      expect(ownerRecords.data.items).toHaveLength(1);
      expect(ownerRecords.data.items[0]?.data).toMatchObject({
        nama: 'Rahasia Pemilik',
        email: 'private@example.test',
      });
    }
    const ownerExport = await openCsvExport('user-1', appId, 'intake_klien');
    expect(ownerExport.ok).toBe(true);
    if (ownerExport.ok) {
      const text = await new Response(ownerExport.data.stream).text();
      expect(text).toContain('Rahasia Pemilik');
    }
    const rows = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM app_records WHERE app_id = ${appId}
    `;
    expect(rows[0]?.count).toBe(1);
  });

  it('does not allow a foreign account to mutate another user or delete their account', async () => {
    const updated = await updateAccountProfile('user-2', 'Nama Lain');
    expect(updated).toEqual({ ok: true, data: { name: 'Nama Lain' } });
    const rows = await sql<{ id: string; name: string; email: string }[]>`
      SELECT id, name, email FROM "user" ORDER BY id
    `;
    expect(rows).toEqual([
      { id: 'user-1', name: 'Pemilik', email: 'owner@example.test' },
      { id: 'user-2', name: 'Nama Lain', email: 'other@example.test' },
    ]);

    const theme = await setStudioThemePreference('user-2', 'lacquer');
    expect(theme).toEqual({ ok: true, data: { theme: 'lacquer' } });
    expect(await loadStudioThemePreference('user-1')).toBe('system');
    expect(await loadStudioThemePreference('user-2')).toBe('lacquer');

    const wrongDelete = await deleteAccount('user-2', 'owner@example.test');
    expect(wrongDelete.ok).toBe(false);
    if (!wrongDelete.ok) expect(wrongDelete.code).toBe('VALIDATION');
    const users = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "user"`;
    expect(users[0]?.count).toBe(2);
  });
});
