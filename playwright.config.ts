import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { ensureTestEnvLoaded } from './tests/helpers/test-env';
import { parseEnv } from './src/lib/env';

ensureTestEnvLoaded();
const env = parseEnv({ ...process.env, NODE_ENV: 'test' });
const explicitBaseUrl = process.env.E2E_BASE_URL;
const derivedPort = explicitBaseUrl ? Number(new URL(explicitBaseUrl).port || 80) : env.PORT;
const port = Number(process.env.E2E_PORT ?? derivedPort);
const baseURL = explicitBaseUrl ?? `http://localhost:${port}`;
const emailOutboxDir = resolve(process.cwd(), '.tmp/email-outbox');

const serverEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value === 'string') serverEnv[key] = value;
}
Object.assign(serverEnv, {
  NODE_ENV: 'production',
  PORT: String(port),
  APP_URL: baseURL,
  EMAIL_TRANSPORT: 'file',
  EMAIL_OUTBOX_DIR: emailOutboxDir,
  MICROAPP_E2E: '1',
});

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    command: `npm run start -- -p ${port}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: serverEnv,
  },
});
