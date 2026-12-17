import { sql } from '@/db/client';

const TRUNCATE_SQL =
  'TRUNCATE TABLE "app_records", "app_versions", "apps", "rate_limits", "session", "account", "verification", "user" RESTART IDENTITY CASCADE';

export async function resetDatabase(): Promise<void> {
  await sql.unsafe(TRUNCATE_SQL);
}
