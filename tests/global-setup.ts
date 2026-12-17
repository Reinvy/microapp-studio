import { prepareTestDatabase } from './helpers/prepare-test-db';

export default async function globalSetup(): Promise<void> {
  await prepareTestDatabase();
}
