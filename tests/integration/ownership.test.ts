import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { validateDocument } from '@/modules/apps/document';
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
  deleteAccount,
  loadStudioThemePreference,
  setStudioThemePreference,
  updateAccountProfile,
} from '@/modules/accounts/server/accounts';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('user-1', 'one@example.com', 'Satu');
  await insertTestUser('user-2', 'two@example.com', 'Dua');
});

describe('ownership isolation', () => {
  it('returns NOT_FOUND for every foreign read and mutation and preserves owner data', async () => {
    const created = await createApp('user-1', 'intake-klien');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const appId = created.data.id;
    const loaded = await loadDraft('user-1', appId);
    if (!loaded.ok) throw new Error('load failed');
    const document = structuredClone(loaded.data.document);

    expect(await listApps('user-2')).toEqual({ ok: true, data: [] });
    expect(await loadDraft('user-2', appId)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await getAppSettings('user-2', appId)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await renameApp('user-2', appId, 'Diretas')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await setAppTheme('user-2', appId, 'moss')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(
      await saveDraft('user-2', appId, {
        document: { ...document, theme: 'moss' },
        expectedRevision: 1,
      }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await deleteApp('user-2', appId, 'Intake Klien')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });

    const ownerDraft = await loadDraft('user-1', appId);
    expect(ownerDraft.ok).toBe(true);
    if (ownerDraft.ok) {
      expect(ownerDraft.data.name).toBe('Intake Klien');
      expect(ownerDraft.data.draftRevision).toBe(1);
      expect(ownerDraft.data.document.theme).toBe('paper');
    }
    expect(validateDocument(document).ok).toBe(true);

    const createdByTwo = await createApp('user-2', null);
    expect(createdByTwo.ok).toBe(true);
    if (!createdByTwo.ok) return;
    const ownerRows = await sql<{ owner_id: string }[]>`
      SELECT owner_id FROM apps WHERE id = ${createdByTwo.data.id}
    `;
    expect(ownerRows[0]?.owner_id).toBe('user-2');
    const listOne = await listApps('user-1');
    expect(listOne.ok).toBe(true);
    if (listOne.ok) expect(listOne.data.map((item) => item.id)).toEqual([appId]);
    const listTwo = await listApps('user-2');
    expect(listTwo.ok).toBe(true);
    if (listTwo.ok) expect(listTwo.data.map((item) => item.id)).toEqual([createdByTwo.data.id]);
  });

  it('scopes account profile and theme updates and delete checks to the owner', async () => {
    const updated = await updateAccountProfile('user-2', 'Nama Dua Baru');
    expect(updated).toEqual({ ok: true, data: { name: 'Nama Dua Baru' } });
    const rows = await sql<{ id: string; name: string; studio_theme: string }[]>`
      SELECT id, name, studio_theme FROM "user" ORDER BY id
    `;
    expect(rows.find((row) => row.id === 'user-1')).toMatchObject({ name: 'Satu' });
    expect(rows.find((row) => row.id === 'user-2')).toMatchObject({ name: 'Nama Dua Baru' });

    const theme = await setStudioThemePreference('user-2', 'paper');
    expect(theme).toEqual({ ok: true, data: { theme: 'paper' } });
    expect(await loadStudioThemePreference('user-1')).toBe('system');
    expect(await loadStudioThemePreference('user-2')).toBe('paper');

    const wrongDelete = await deleteAccount('user-2', 'one@example.com');
    expect(wrongDelete.ok).toBe(false);
    if (!wrongDelete.ok) expect(wrongDelete.code).toBe('VALIDATION');
    const users = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM "user"`;
    expect(users[0]?.count).toBe(2);
  });
});
