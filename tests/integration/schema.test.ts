import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { createApp } from '@/modules/apps/server/apps';
import { publishApp } from '@/modules/apps/server/publish';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('schema-user', 'schema@example.test');
});

describe('PostgreSQL schema and migrations', () => {
  it('creates all Better Auth and product tables, constraints, foreign keys, and indexes', async () => {
    const tables = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `;
    expect(tables.map((row) => row.table_name)).toEqual([
      'account',
      'app_records',
      'app_versions',
      'apps',
      'rate_limits',
      'session',
      'user',
      'verification',
    ]);

    const migrations = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations
    `;
    expect(migrations[0]?.count ?? 0).toBeGreaterThan(0);

    const appColumns = await sql<{ column_name: string; data_type: string; is_nullable: string }[]>`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'apps'
      ORDER BY ordinal_position
    `;
    expect(appColumns.map((row) => row.column_name)).toEqual([
      'id',
      'owner_id',
      'name',
      'slug',
      'status',
      'draft_document',
      'draft_revision',
      'published_version_id',
      'created_at',
      'updated_at',
    ]);
    const byName = new Map(appColumns.map((row) => [row.column_name, row]));
    expect(byName.get('id')?.data_type).toBe('uuid');
    expect(byName.get('draft_document')?.data_type).toBe('jsonb');
    expect(byName.get('created_at')?.data_type).toBe('timestamp with time zone');
    expect(byName.get('slug')?.is_nullable).toBe('YES');
    expect(byName.get('published_version_id')?.is_nullable).toBe('YES');

    const recordVersionColumn = await sql<{ is_nullable: string }[]>`
      SELECT is_nullable FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'app_records' AND column_name = 'version_id'
    `;
    expect(recordVersionColumn[0]?.is_nullable).toBe('YES');

    const themeDefault = await sql<{ column_default: string | null }[]>`
      SELECT column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user' AND column_name = 'studio_theme'
    `;
    expect(themeDefault[0]?.column_default).toBe("'light'::text");

    await sql`
      INSERT INTO "user" (id, name, email, email_verified)
      VALUES ('default-theme-user', 'Default', 'default-theme@example.test', true)
    `;
    const insertedTheme = await sql<{ studio_theme: string }[]>`
      SELECT studio_theme FROM "user" WHERE id = 'default-theme-user'
    `;
    expect(insertedTheme[0]?.studio_theme).toBe('light');

    const userConstraints = await sql<{ conname: string; definition: string }[]>`
      SELECT con.conname, pg_get_constraintdef(con.oid) AS definition
      FROM pg_constraint con
      JOIN pg_class cls ON cls.oid = con.conrelid
      JOIN pg_namespace ns ON ns.oid = cls.relnamespace
      WHERE ns.nspname = 'public' AND cls.relname = 'user' AND con.contype = 'c'
    `;
    expect(userConstraints.some((row) => row.conname === 'user_studio_theme_check')).toBe(true);
    await expect(
      sql`UPDATE "user" SET studio_theme = 'paper' WHERE id = 'default-theme-user'`,
    ).rejects.toThrow();
    await expect(
      sql`UPDATE "user" SET studio_theme = 'lacquer' WHERE id = 'default-theme-user'`,
    ).rejects.toThrow();

    const constraints = await sql<{ type: string; definition: string }[]>`
      SELECT con.contype AS type, pg_get_constraintdef(con.oid) AS definition
      FROM pg_constraint con
      JOIN pg_class cls ON cls.oid = con.conrelid
      JOIN pg_namespace ns ON ns.oid = cls.relnamespace
      WHERE ns.nspname = 'public' AND cls.relname IN ('apps', 'app_versions', 'app_records', 'rate_limits')
    `;
    expect(
      constraints.some(
        (row) =>
          row.type === 'c' &&
          row.definition.includes('status') &&
          row.definition.includes('draft') &&
          row.definition.includes('published'),
      ),
    ).toBe(true);
    expect(
      constraints.some(
        (row) =>
          row.type === 'u' &&
          row.definition.includes('app_id') &&
          row.definition.includes('version'),
      ),
    ).toBe(true);
    expect(
      constraints.some(
        (row) =>
          row.type === 'p' && row.definition.includes('scope') && row.definition.includes('window_start'),
      ),
    ).toBe(true);
    expect(
      constraints.some(
        (row) =>
          row.type === 'f' &&
          row.definition.includes('published_version_id') &&
          row.definition.includes('ON DELETE SET NULL'),
      ),
    ).toBe(true);
    expect(
      constraints.some(
        (row) =>
          row.type === 'f' &&
          row.definition.includes('owner_id') &&
          row.definition.includes('ON DELETE CASCADE'),
      ),
    ).toBe(true);
    expect(
      constraints.some(
        (row) =>
          row.type === 'f' &&
          row.definition.includes('app_id') &&
          row.definition.includes('ON DELETE CASCADE'),
      ),
    ).toBe(true);

    const indexes = await sql<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes WHERE schemaname = 'public'
    `;
    const indexNames = new Set(indexes.map((row) => row.indexname));
    for (const expected of [
      'apps_owner_id_updated_at_idx',
      'app_versions_app_id_version_idx',
      'app_records_app_collection_created_idx',
      'app_records_app_collection_updated_idx',
      'rate_limits_window_start_idx',
    ]) {
      expect(indexNames.has(expected), expected).toBe(true);
    }
  });

  it('enforces status check, unique slug/version, cascades, set null, and UUIDv7 IDs', async () => {
    const created = await createApp('schema-user', 'intake-klien');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const appId = created.data.id;
    expect(appId).toMatch(UUID_V7);

    await expect(
      sql`
        INSERT INTO apps (id, owner_id, name, status, draft_document)
        VALUES (gen_random_uuid(), 'schema-user', 'Invalid', 'archived', '{}'::jsonb)
      `,
    ).rejects.toThrow();

    const published = await publishApp('schema-user', appId, { slug: 'schema-app' });
    expect(published.ok).toBe(true);
    if (!published.ok) return;
    const versionId = published.data.versionId;
    expect(versionId).toMatch(UUID_V7);

    await expect(
      sql`
        INSERT INTO app_versions (id, app_id, version, document)
        VALUES (gen_random_uuid(), ${appId}, ${published.data.version}, '{}'::jsonb)
      `,
    ).rejects.toThrow();

    await expect(
      sql`
        INSERT INTO apps (id, owner_id, name, slug, status, draft_document)
        VALUES (gen_random_uuid(), 'schema-user', 'Duplicate', 'schema-app', 'draft', '{}'::jsonb)
      `,
    ).rejects.toThrow();

    const inserted = await sql<{ id: string }[]>`
      INSERT INTO app_records (id, app_id, version_id, collection_key, data)
      VALUES (gen_random_uuid(), ${appId}, ${versionId}, 'intake_klien', '{}'::jsonb)
      RETURNING id
    `;
    const recordId = inserted[0]?.id;
    expect(recordId).toBeTruthy();

    await sql`DELETE FROM app_versions WHERE id = ${versionId}`;
    const afterVersionDelete = await sql<{ published_version_id: string | null }[]>`
      SELECT published_version_id FROM apps WHERE id = ${appId}
    `;
    expect(afterVersionDelete[0]?.published_version_id).toBeNull();
    const recordsAfterVersionDelete = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM app_records WHERE app_id = ${appId}
    `;
    expect(recordsAfterVersionDelete[0]?.count).toBe(0);

    const draftRecord = await sql<{ id: string; version_id: string | null }[]>`
      INSERT INTO app_records (id, app_id, version_id, collection_key, data)
      VALUES (gen_random_uuid(), ${appId}, NULL, 'intake_klien', '{"draft":true}'::jsonb)
      RETURNING id, version_id
    `;
    expect(draftRecord[0]?.version_id).toBeNull();

    await sql`DELETE FROM "user" WHERE id = 'schema-user'`;
    const appsAfterUserDelete = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM apps WHERE id = ${appId}
    `;
    expect(appsAfterUserDelete[0]?.count).toBe(0);
  });
});
