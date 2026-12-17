import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

async function waitForHealth(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
    } catch {
      // Server still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

if (!process.env.DATABASE_URL && existsSync('.env')) {
  process.loadEnvFile('.env');
}
if (!existsSync('.next/BUILD_ID')) {
  console.error('load:test requires a successful production build (npm run build)');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('load:test requires DATABASE_URL');
  process.exit(1);
}

const port = 3100;
const child = spawn('next', ['start', '-p', String(port)], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: {
    ...process.env,
    PORT: String(port),
    APP_URL: `http://127.0.0.1:${port}`,
    EMAIL_TRANSPORT: 'resend',
    RESEND_API_KEY: process.env.RESEND_API_KEY || 're_load_test_placeholder',
    EMAIL_FROM: process.env.EMAIL_FROM || 'MicroApp Studio <noreply@example.test>',
    SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'support@example.test',
  },
});

try {
  const response = await waitForHealth(`http://127.0.0.1:${port}/api/health`, 30_000);
  console.log(`load:test preflight healthy: ${response.status}`);
} finally {
  child.kill('SIGTERM');
}
