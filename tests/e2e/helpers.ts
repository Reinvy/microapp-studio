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
