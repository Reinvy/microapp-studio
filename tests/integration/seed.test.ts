import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { signInWithPassword } from '@/modules/accounts/server/password';
import { resetDatabase } from '../helpers/reset-db';

const execFileAsync = promisify(execFile);

async function runSeed(env: Record<string, string>): Promise<{ stdout: string; stderr: string }> {
  return execFileAsync(process.execPath, ['scripts/seed.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    timeout: 20_000,
  });
}

async function runSeedExpectFailure(
  env: Record<string, string>,
): Promise<{ code?: number; stderr?: string }> {
  try {
    const result = await runSeed(env);
    throw new Error(`seed unexpectedly succeeded: ${result.stdout}`);
  } catch (error) {
    const failure = error as { code?: number; stderr?: string };
    if (typeof failure.stderr !== 'string') throw error;
    return failure;
  }
}

describe('default account seed', () => {
  it('creates an idempotent default credential account that can sign in with password', async () => {
    await resetDatabase();
    const email = 'seed-default@example.test';
    const password = 'SandiSeed123';

    const first = await runSeed({
      SEED_EMAIL: email,
      SEED_PASSWORD: password,
      SEED_NAME: 'Akun Seed',
    });
    expect(first.stdout).toContain(email);
    expect(first.stdout).toContain('Akun bawaan siap dipakai login');

    // Re-running updates the same user instead of duplicating rows.
    await runSeed({ SEED_EMAIL: email, SEED_PASSWORD: password, SEED_NAME: 'Akun Seed' });
    const users = await sql<
      { id: string; email: string; name: string; email_verified: boolean; studio_theme: string }[]
    >`SELECT id, email, name, email_verified, studio_theme FROM "user" WHERE email = ${email}`;
    expect(users).toHaveLength(1);
    expect(users[0]?.name).toBe('Akun Seed');
    expect(users[0]?.email_verified).toBe(true);
    expect(users[0]?.studio_theme).toBe('light');
    const userId = users[0]?.id ?? '';

    const accounts = await sql<{ provider_id: string; password: string | null }[]>`
      SELECT provider_id, password FROM account WHERE user_id = ${userId}
    `;
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.provider_id).toBe('credential');
    expect(accounts[0]?.password).toBeTruthy();
    expect(accounts[0]?.password).not.toContain(password);

    const signIn = await signInWithPassword({
      email,
      password,
      next: null,
      headers: new Headers({ 'x-forwarded-for': '203.0.113.210' }),
    });
    expect(signIn).toEqual({ ok: true, data: { next: '/studio' } });

    // Re-seeding with a new password rotates the stored hash for the same account.
    await runSeed({ SEED_EMAIL: email, SEED_PASSWORD: 'SandiSeedBaru456' });
    const oldPassword = await signInWithPassword({
      email,
      password,
      next: null,
      headers: new Headers({ 'x-forwarded-for': '203.0.113.211' }),
    });
    expect(oldPassword.ok).toBe(false);
    const newPassword = await signInWithPassword({
      email,
      password: 'SandiSeedBaru456',
      next: null,
      headers: new Headers({ 'x-forwarded-for': '203.0.113.212' }),
    });
    expect(newPassword).toEqual({ ok: true, data: { next: '/studio' } });

    const userCount = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM "user" WHERE email = ${email}
    `;
    expect(userCount[0]?.count).toBe(1);
    const credentialCount = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM account WHERE user_id = ${userId} AND provider_id = 'credential'
    `;
    expect(credentialCount[0]?.count).toBe(1);
  });

  it('refuses to run in production without explicit opt-in and validates inputs', async () => {
    const production = await runSeedExpectFailure({
      NODE_ENV: 'production',
      SEED_ALLOW_PRODUCTION: '0',
    });
    expect(production.code).toBe(1);
    expect(production.stderr).toContain('ditolak di production');

    const weak = await runSeedExpectFailure({
      SEED_EMAIL: 'valid@example.test',
      SEED_PASSWORD: 'pendek',
    });
    expect(weak.code).toBe(1);
    expect(weak.stderr).toContain('8–128 karakter');

    const badEmail = await runSeedExpectFailure({
      SEED_EMAIL: 'bukan-email',
      SEED_PASSWORD: 'SandiSeed123',
    });
    expect(badEmail.code).toBe(1);
    expect(badEmail.stderr).toContain('SEED_EMAIL tidak valid');
  });
});
