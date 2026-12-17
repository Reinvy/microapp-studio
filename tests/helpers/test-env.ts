import { existsSync } from 'node:fs';

export function ensureTestEnvLoaded(): void {
  const missing = ['DATABASE_URL', 'APP_URL', 'BETTER_AUTH_SECRET', 'EMAIL_TRANSPORT'].some(
    (name) => !process.env[name],
  );
  if (missing && existsSync('.env.test')) {
    process.loadEnvFile('.env.test');
  }
}
