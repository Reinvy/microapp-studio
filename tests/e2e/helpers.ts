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
  await page.getByRole('button', { name: 'Masuk dengan tautan email' }).click();
  await page.locator('#login-email').fill(email);
  await page.getByRole('button', { name: 'Kirim tautan masuk' }).click();
  await expect(page.getByText('Periksa email Anda')).toBeVisible();
  const message = await waitForOutboxEmail(email);
  await page.goto(message.url);
  await page.waitForLoadState('load');
  return message;
}

export interface PasswordAccount {
  email: string;
  password: string;
  name: string;
}

export function uniquePasswordAccount(prefix = 'e2e'): PasswordAccount {
  return {
    email: uniqueEmail(prefix),
    password: 'RahasiaSekali123',
    name: 'Pengguna E2E',
  };
}

export async function signUpWithPassword(page: Page, account: PasswordAccount): Promise<void> {
  await clearRateLimits();
  await page.goto('/login');
  await page.getByRole('button', { name: 'Daftar', exact: true }).click();
  await page.locator('#signup-name').fill(account.name);
  await page.locator('#signup-email').fill(account.email);
  await page.locator('#signup-password').fill(account.password);
  await page.getByRole('button', { name: 'Buat akun', exact: true }).click();
  await page.waitForURL(/\/studio$/, { timeout: 15_000 });
}

export async function loginWithPassword(
  page: Page,
  account: PasswordAccount,
  nextPath?: string,
): Promise<void> {
  await clearRateLimits();
  const loginPath = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';
  await page.goto(loginPath);
  await page.locator('#signin-email').fill(account.email);
  await page.locator('#signin-password').fill(account.password);
  await page
    .locator('form')
    .filter({ has: page.locator('#signin-password') })
    .getByRole('button', { name: 'Masuk', exact: true })
    .click();
  const expected = nextPath ?? '/studio';
  await page.waitForURL((url) => url.pathname === expected.split('?')[0], { timeout: 15_000 });
}

/** Creates a blank V2 app from /studio/new and returns its app id. */
export async function createBlankApp(page: Page): Promise<string> {
  await page.goto('/studio/new');
  await page.getByRole('button', { name: 'Mulai dengan kanvas kosong' }).first().click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
  return page.url().split('/').pop() ?? '';
}

/** Creates an app from a template slug on /studio/new and returns its app id. */
export async function createAppFromTemplate(page: Page, slug: string): Promise<string> {
  const response = await page.goto(`/studio/new?template=${encodeURIComponent(slug)}`);
  expect(response?.status(), `template ${slug}`).toBe(200);
  await page.getByRole('button', { name: 'Buat dari template' }).click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
  return page.url().split('/').pop() ?? '';
}

/** Publishes the currently open editor app through the V5 review sheet. */
export async function publishEditorApp(page: Page, slug: string): Promise<void> {
  await page.getByRole('button', { name: 'Terbitkan', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Tinjau & terbitkan' });
  await expect(review).toBeVisible();
  const slugInput = review.locator('#publish-slug-input');
  if (await slugInput.isEditable().catch(() => false)) {
    await slugInput.fill(slug);
  }
  await review.getByRole('button', { name: 'Terbitkan versi baru', exact: true }).click();
  await expect(review.getByText('Aplikasi berhasil diterbitkan')).toBeVisible({
    timeout: 10_000,
  });
}

/** Closes the publish review sheet. */
export async function closePublishReview(page: Page): Promise<void> {
  const review = page.getByRole('dialog', { name: 'Tinjau & terbitkan' });
  const closeButton = review.getByRole('button', { name: 'Tutup', exact: true });
  if (await closeButton.isVisible().catch(() => false)) {
    await closeButton.click();
  } else {
    await review.getByRole('button', { name: 'Tutup panel' }).click();
  }
  await expect(review).toBeHidden();
}
