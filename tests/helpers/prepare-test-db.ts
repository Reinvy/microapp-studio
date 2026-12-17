import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { parseEnv } from '../../src/lib/env';
import { ensureTestEnvLoaded } from './test-env';

export async function prepareTestDatabase(): Promise<void> {
  ensureTestEnvLoaded();
  const env = parseEnv({ ...process.env, NODE_ENV: 'test' });
  const url = new URL(env.DATABASE_URL);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against database "${databaseName}": test database name must end in _test`,
    );
  }

  const migrationsFolder = resolve(process.cwd(), 'drizzle');
  if (!existsSync(migrationsFolder)) {
    throw new Error('Missing drizzle migrations folder');
  }

  const client = postgres(env.DATABASE_URL, { max: 1, onnotice: () => undefined });
  try {
    await migrate(drizzle(client), { migrationsFolder });
    await client.unsafe(
      'TRUNCATE TABLE "app_records", "app_versions", "apps", "rate_limits", "session", "account", "verification", "user" RESTART IDENTITY CASCADE',
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}
