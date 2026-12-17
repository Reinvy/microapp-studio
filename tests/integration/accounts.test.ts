import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { copy } from '@/lib/copy';
import { newUuidV7 } from '@/lib/ids';
import {
  deleteAccount,
  loadStudioThemePreference,
  setStudioThemePreference,
  updateAccountProfile,
} from '@/modules/accounts/server/accounts';
import { createApp } from '@/modules/apps/server/apps';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('user-1', 'one@example.com', 'Satu');
  await insertTestUser('user-2', 'two@example.com', 'Dua');
});

describe('account profile, theme, and deletion', () => {
  it('updates the optional name with trimming and validation', async () => {
    const updated = await updateAccountProfile('user-1', '  Rani Putri  ');
    expect(updated).toEqual({ ok: true, data: { name: 'Rani Putri' } });
    const rows = await sql<{ id: string; name: string }[]>`
      SELECT id, name FROM "user" ORDER BY id
    `;
    expect(rows.find((row) => row.id === 'user-1')?.name).toBe('Rani Putri');
    expect(rows.find((row) => row.id === 'user-2')?.name).toBe('Dua');

    expect(await updateAccountProfile('user-1', '')).toEqual({ ok: true, data: { name: '' } });
    const invalid = await updateAccountProfile('user-1', 'a'.repeat(81));
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.code).toBe('VALIDATION');
      expect(invalid.fieldErrors?.name).toBe(copy.settings.nameInvalid);
    }
    const missing = await updateAccountProfile('missing-user', 'Nama');
    expect(missing).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('persists and validates the Studio theme preference', async () => {
    expect(await loadStudioThemePreference('user-1')).toBe('system');
    expect(await setStudioThemePreference('user-1', 'paper')).toEqual({
      ok: true,
      data: { theme: 'paper' },
    });
    expect(await loadStudioThemePreference('user-1')).toBe('paper');
    const dbRow = await sql<{ studio_theme: string }[]>`
      SELECT studio_theme FROM "user" WHERE id = 'user-1'
    `;
    expect(dbRow[0]?.studio_theme).toBe('paper');

    expect(await setStudioThemePreference('user-1', 'lacquer')).toEqual({
      ok: true,
      data: { theme: 'lacquer' },
    });
    expect(await setStudioThemePreference('user-1', 'system')).toEqual({
      ok: true,
      data: { theme: 'system' },
    });
    const invalid = await setStudioThemePreference('user-1', 'moss');
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.code).toBe('VALIDATION');
    const missing = await setStudioThemePreference('missing-user', 'paper');
    expect(missing).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('deletes only after typed email confirmation and cascades apps versions records sessions accounts', async () => {
    const app = await createApp('user-1', 'intake-klien');
    if (!app.ok) throw new Error('create failed');
    const versionId = newUuidV7();
    const recordId = newUuidV7();
    await sql`
      INSERT INTO app_versions (id, app_id, version, document)
      VALUES (${versionId}, ${app.data.id}, 0, '{}'::jsonb)
    `;
    await sql`
      INSERT INTO app_records (id, app_id, version_id, collection_key, data)
      VALUES (${recordId}, ${app.data.id}, ${versionId}, 'intake_klien', '{}'::jsonb)
    `;
    await sql`
      INSERT INTO "session" (id, expires_at, token, user_id)
      VALUES ('session-1', ${new Date(Date.now() + 86_400_000).toISOString()}::timestamptz, 'token-1', 'user-1')
    `;
    await sql`
      INSERT INTO account (id, account_id, provider_id, user_id)
      VALUES ('account-1', 'magic-link-user-1', 'magic-link', 'user-1')
    `;

    const otherApp = await createApp('user-2', null);
    if (!otherApp.ok) throw new Error('create failed');
    const otherVersion = newUuidV7();
    const otherRecord = newUuidV7();
    await sql`
      INSERT INTO app_versions (id, app_id, version, document)
      VALUES (${otherVersion}, ${otherApp.data.id}, 0, '{}'::jsonb)
    `;
    await sql`
      INSERT INTO app_records (id, app_id, version_id, collection_key, data)
      VALUES (${otherRecord}, ${otherApp.data.id}, ${otherVersion}, 'koleksi', '{}'::jsonb)
    `;
    await sql`
      INSERT INTO "session" (id, expires_at, token, user_id)
      VALUES ('session-2', ${new Date(Date.now() + 86_400_000).toISOString()}::timestamptz, 'token-2', 'user-2')
    `;

    const mismatch = await deleteAccount('user-1', 'wrong@example.com');
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) {
      expect(mismatch.code).toBe('VALIDATION');
      expect(mismatch.fieldErrors?.confirmEmail).toBe(copy.settings.emailMismatch);
    }
    const before = await sql<{ users: number; apps: number; versions: number; records: number; sessions: number }[]>`
      SELECT
        (SELECT count(*)::int FROM "user") AS users,
        (SELECT count(*)::int FROM apps) AS apps,
        (SELECT count(*)::int FROM app_versions) AS versions,
        (SELECT count(*)::int FROM app_records) AS records,
        (SELECT count(*)::int FROM "session") AS sessions
    `;
    expect(before[0]).toEqual({ users: 2, apps: 2, versions: 2, records: 2, sessions: 2 });

    const deleted = await deleteAccount('user-1', '  ONE@EXAMPLE.COM ');
    expect(deleted).toEqual({ ok: true, data: null });
    const after = await sql<
      {
        users: number;
        accounts: number;
        sessions: number;
        apps: number;
        versions: number;
        records: number;
        remainingUserId: string | null;
      }[]
    >`
      SELECT
        (SELECT count(*)::int FROM "user") AS users,
        (SELECT count(*)::int FROM account) AS accounts,
        (SELECT count(*)::int FROM "session") AS sessions,
        (SELECT count(*)::int FROM apps) AS apps,
        (SELECT count(*)::int FROM app_versions) AS versions,
        (SELECT count(*)::int FROM app_records) AS records,
        (SELECT id FROM "user" LIMIT 1) AS "remainingUserId"
    `;
    expect(after[0]).toEqual({
      users: 1,
      accounts: 0,
      sessions: 1,
      apps: 1,
      versions: 1,
      records: 1,
      remainingUserId: 'user-2',
    });
    const missing = await deleteAccount('user-1', 'one@example.com');
    expect(missing).toEqual({ ok: false, code: 'NOT_FOUND' });
  });
});
