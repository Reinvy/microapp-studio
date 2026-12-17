import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { prepareTestDatabase } from '../helpers/prepare-test-db';

export default async function globalSetup(): Promise<void> {
  await prepareTestDatabase();
  const emailOutboxDir = resolve(process.cwd(), '.tmp/email-outbox');
  rmSync(emailOutboxDir, { recursive: true, force: true });
  mkdirSync(emailOutboxDir, { recursive: true });
}
