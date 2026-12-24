import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const legacyPackages = [
  'tailwindcss',
  'tailwindcss/**',
  '@tailwindcss/**',
  'zustand',
  'zustand/**',
  'dexie',
  'dexie/**',
  'monaco-editor',
  'monaco-editor/**',
  'sql.js',
  'sql.js/**',
  '@sqlite.org/**',
  'wa-sqlite',
  'wa-sqlite/**',
  'absurd-sql',
  'absurd-sql/**',
  'iframe-resizer',
  '@microapp/**',
];

const serverOnlyPatterns = [
  {
    group: [
      '@/db/**',
      '@/db',
      '**/db/**',
      '**/modules/*/server/**',
      'next/headers',
      'postgres',
      'better-auth',
      'better-auth/**',
      '@/modules/accounts/auth',
      '@/lib/logger',
    ],
    message: 'Client components and shared UI must not import database, auth, or server modules.',
  },
];

const clientAppImportPattern = {
  regex: '^@/app/(?!.*\\/actions(?:\\.ts)?$).*',
  message: 'Client components may import src/app only through actions.ts server entry points.',
};

const config = [
  ...nextVitals,
  ...nextTypescript,
  {
    ignores: [
      '.next/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'blob-report/**',
      'drizzle/**',
      '.impeccable/**',
      '.opencode/**',
      '.tmp/**',
      'next-env.d.ts',
    ],
  },
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-ignore': true, 'ts-nocheck': true }],
      'react/no-danger': 'error',
    },
  },
  {
    files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...legacyPackages.map((name) => ({ group: [name], message: 'Legacy v3 packages are not allowed.' }))] }],
    },
  },
  {
    files: ['src/modules/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...legacyPackages.map((name) => ({ group: [name], message: 'Legacy v3 packages are not allowed.' })),
            {
              group: ['@/app/**', '**/app/**'],
              message: 'Modules must not import src/app code.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/components/**/*.{ts,tsx}', '**/*.client.tsx', '**/*-client.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...legacyPackages.map((name) => ({ group: [name], message: 'Legacy v3 packages are not allowed.' })),
            ...serverOnlyPatterns,
            clientAppImportPattern,
          ],
        },
      ],
    },
  },
];

export default config;
