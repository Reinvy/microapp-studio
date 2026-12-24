import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

const isTest = process.env.NODE_ENV === 'test';

if (!process.env.DATABASE_URL) {
  if (isTest && existsSync('.env.test')) {
    process.loadEnvFile('.env.test');
  }
  if (!process.env.DATABASE_URL && existsSync('.env')) {
    process.loadEnvFile('.env');
  }
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required to run database migrations.');
  process.exit(1);
}

const migrationsFolder = process.env.MIGRATIONS_FOLDER
  ? resolve(process.env.MIGRATIONS_FOLDER)
  : resolve(process.cwd(), 'drizzle');

function safeErrorSummary(error, url) {
  if (!(error instanceof Error)) return { name: 'UnknownError' };
  const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const safeMessage = error.message
    .replace(new RegExp(escapedUrl, 'g'), '[redacted-url]')
    .replace(/:\/\/[^@\s/]+@/g, '://[redacted]@');
  const code =
    'code' in error && typeof error.code === 'string' ? error.code : undefined;
  return { name: error.name, message: safeMessage, ...(code ? { code } : {}) };
}

const client = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
try {
  await migrate(drizzle(client), { migrationsFolder });
  console.log('Database migrations applied successfully.');
} catch (error) {
  console.error('Database migration failed:', safeErrorSummary(error, databaseUrl));
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 5 });
}
