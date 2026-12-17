import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { ensureTestEnvLoaded } from './tests/helpers/test-env';

ensureTestEnvLoaded();

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    globals: true,
    globalSetup: ['./tests/global-setup.ts'],
    fileParallelism: false,
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'tests/unit/**/*.test.ts',
            'tests/integration/**/*.test.ts',
            'tests/security/**/*.test.ts',
          ],
          exclude: ['**/*.test.tsx'],
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: ['tests/**/*.test.tsx'],
          setupFiles: ['./tests/setup/jsdom.ts'],
        },
      },
    ],
  },
});
