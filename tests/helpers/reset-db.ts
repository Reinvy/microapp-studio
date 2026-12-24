import { sql } from '@/db/client';

const TRUNCATE_SQL =
  'TRUNCATE TABLE "app_records", "app_versions", "apps", "rate_limits", "session", "account", "verification", "user" RESTART IDENTITY CASCADE';

export async function resetDatabase(): Promise<void> {
  await sql.unsafe(TRUNCATE_SQL);
}

export async function insertTestUser(
  id: string,
  email: string,
  name = '',
  studioTheme = 'system',
): Promise<void> {
  await sql`
    INSERT INTO "user" (id, name, email, email_verified, studio_theme)
    VALUES (${id}, ${name}, ${email}, true, ${studioTheme})
  `;
}
