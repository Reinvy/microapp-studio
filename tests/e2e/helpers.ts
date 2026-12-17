import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import postgres from 'postgres';
import { ensureTestEnvLoaded } from '../helpers/test-env';

export interface OutboxEmail {
  to: string;
  url: string;
  createdAt: string;
}

export function emailOutboxDir(): string {
  return resolve(process.cwd(), '.tmp/email-outbox');
}

export async function clearRateLimits(): Promise<void> {
  ensureTestEnvLoaded();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required for e2e cleanup');
  const client = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  try {
    await client`DELETE FROM rate_limits`;
  } finally {
    await client.end({ timeout: 5 });
  }
}

async function withTestDb<T>(query: (client: postgres.Sql) => Promise<T>): Promise<T> {
  ensureTestEnvLoaded();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required for e2e checks');
  const client = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  try {
    return await query(client);
  } finally {
    await client.end({ timeout: 5 });
  }
}

export async function draftRevision(appId: string): Promise<number> {
  const rows = await withTestDb(
    (client) =>
      client<{ draft_revision: number }[]>`SELECT draft_revision FROM apps WHERE id = ${appId}`,
  );
  return rows[0]?.draft_revision ?? 0;
}

export async function appRecordCount(appId: string): Promise<number> {
  const rows = await withTestDb(
    (client) =>
      client<{ count: number }[]>`SELECT count(*)::int AS count FROM app_records WHERE app_id = ${appId}`,
  );
  return rows[0]?.count ?? 0;
}

export async function publishedVersionId(appId: string): Promise<string | null> {
  const rows = await withTestDb(
    (client) =>
      client<{ published_version_id: string | null }[]>`
        SELECT published_version_id FROM apps WHERE id = ${appId}
      `,
  );
  return rows[0]?.published_version_id ?? null;
}

export async function seedTestRecords(
  appId: string,
  versionId: string,
  collectionKey: string,
  rows: ReadonlyArray<{ data: Record<string, unknown>; createdAt: string }>,
): Promise<void> {
  await withTestDb(async (client) => {
    for (const row of rows) {
      await client`
        INSERT INTO app_records (id, app_id, version_id, collection_key, data, created_at, updated_at)
        VALUES (
          ${crypto.randomUUID()},
          ${appId}::uuid,
          ${versionId}::uuid,
          ${collectionKey},
          ${JSON.stringify(row.data)}::jsonb,
          ${row.createdAt}::timestamptz,
          ${row.createdAt}::timestamptz
        )
      `;
    }
  });
}

export async function latestAppRecord(
  appId: string,
): Promise<{ collectionKey: string; data: Record<string, unknown> } | null> {
  const rows = await withTestDb(
    (client) =>
      client<{ collection_key: string; data: Record<string, unknown> }[]>`
        SELECT collection_key, data FROM app_records
        WHERE app_id = ${appId}
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      `,
  );
  const row = rows[0];
  if (!row) return null;
  return { collectionKey: row.collection_key, data: row.data };
}

async function findOutboxEmail(to: string): Promise<OutboxEmail | null> {
  const dir = emailOutboxDir();
  let files: string[] = [];
  try {
    files = await readdir(dir);
  } catch {
    return null;
  }
  files.sort().reverse();
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    try {
      const parsed = JSON.parse(await readFile(resolve(dir, file), 'utf8')) as Partial<OutboxEmail>;
      if (parsed.to === to && typeof parsed.url === 'string' && typeof parsed.createdAt === 'string') {
        return { to: parsed.to, url: parsed.url, createdAt: parsed.createdAt };
      }
    } catch {
      // Ignore partially written or unrelated files.
    }
  }
  return null;
}

export async function waitForOutboxEmail(to: string): Promise<OutboxEmail> {
  await expect
    .poll(async () => (await findOutboxEmail(to)) !== null, {
      timeout: 10_000,
      intervals: [50, 100, 200, 400],
    })
    .toBe(true);
  const found = await findOutboxEmail(to);
  if (!found) throw new Error('Magic link email was not written to the outbox');
  return found;
}

export function uniqueEmail(prefix = 'e2e'): string {
  return `${prefix}-${crypto.randomUUID()}@example.test`;
}

export async function loginWithMagicLink(
  page: Page,
  email: string,
  nextPath?: string,
): Promise<OutboxEmail> {
  await clearRateLimits();
  const loginPath = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';
  await page.goto(loginPath);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Kirim tautan masuk' }).click();
  await expect(page.getByText('Periksa email Anda')).toBeVisible();
  const message = await waitForOutboxEmail(email);
  await page.goto(message.url);
  await page.waitForLoadState('load');
  return message;
}
