import { expect, test } from '@playwright/test';
import {
  clearRateLimits,
  loginWithMagicLink,
  loginWithPassword,
  signUpWithPassword,
  uniqueEmail,
  uniquePasswordAccount,
} from './helpers';

test.describe('email + password authentication', () => {
  test('signs up, signs out, rejects a wrong password, and signs back in with password', async ({
    page,
  }) => {
    const account = uniquePasswordAccount('password');
    await signUpWithPassword(page, account);
    await expect(page).toHaveURL(/\/studio$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Aplikasi Anda' })).toBeVisible();

    const cookies = await page.context().cookies();
    const sessionCookie = cookies.find((cookie) => cookie.name.includes('session_token'));
    expect(sessionCookie?.httpOnly).toBe(true);
    expect(sessionCookie?.sameSite).toBe('Lax');

    await page.goto('/login');
    await expect(page).toHaveURL(/\/studio$/);

    await page.goto('/settings');
    await page.getByRole('button', { name: 'Keluar' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.locator('#signin-email').fill(account.email);
    await page.locator('#signin-password').fill('sandi-yang-salah');
    await page
      .locator('form')
      .filter({ has: page.locator('#signin-password') })
      .getByRole('button', { name: 'Masuk', exact: true })
      .click();
    await expect(page.getByText('Email atau kata sandi salah. Periksa kembali lalu coba lagi.').first()).toBeVisible();
    await expect(page.locator('#signin-email')).toHaveValue(account.email);

    await page.locator('#signin-password').fill(account.password);
    await page
      .locator('form')
      .filter({ has: page.locator('#signin-password') })
      .getByRole('button', { name: 'Masuk', exact: true })
      .click();
    await expect(page).toHaveURL(/\/studio$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Aplikasi Anda' })).toBeVisible();
  });

  test('validates sign-up fields and blocks duplicate emails', async ({ page }) => {
    await clearRateLimits();
    const account = uniquePasswordAccount('signup');
    await signUpWithPassword(page, account);

    await page.goto('/settings');
    await page.getByRole('button', { name: 'Keluar' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByRole('button', { name: 'Daftar', exact: true }).click();
    await page.locator('#signup-email').fill(account.email);
    await page.locator('#signup-password').fill('pendek');
    await page.getByRole('button', { name: 'Buat akun', exact: true }).click();
    await expect(page.getByText('Kata sandi minimal 8 karakter.').first()).toBeVisible();

    await page.locator('#signup-email').fill(account.email);
    await page.locator('#signup-password').fill('RahasiaLain123');
    await page.getByRole('button', { name: 'Buat akun', exact: true }).click();
    await expect(
      page.getByText('Email ini sudah terdaftar. Silakan masuk dengan kata sandi Anda.').first(),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Masuk', exact: true }).first().click();
    await page.locator('#signin-email').fill('bukan-email');
    await page.locator('#signin-password').fill('RahasiaLain123');
    await page
      .locator('form')
      .filter({ has: page.locator('#signin-password') })
      .getByRole('button', { name: 'Masuk', exact: true })
      .click();
    await expect(page.getByText('Masukkan alamat email yang valid.').first()).toBeVisible();
  });

  test('changes password from settings and signs in with the new password', async ({ page }) => {
    const account = uniquePasswordAccount('change');
    await signUpWithPassword(page, account);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Kata sandi' })).toBeVisible();

    await page.locator('#account-current-password').fill('bukan-sandi-ini');
    await page.locator('#account-new-password').fill('SandiBaru456');
    await page.getByRole('button', { name: 'Simpan kata sandi' }).click();
    await expect(page.getByText('Kata sandi saat ini tidak sesuai.').first()).toBeVisible();

    await page.locator('#account-current-password').fill(account.password);
    await page.locator('#account-new-password').fill('SandiBaru456');
    await page.getByRole('button', { name: 'Simpan kata sandi' }).click();
    await expect(page.getByText('Kata sandi tersimpan.').first()).toBeVisible();

    await page.getByRole('button', { name: 'Keluar' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await loginWithPassword(
      page,
      { ...account, password: 'SandiBaru456' },
      '/settings',
    );
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { name: 'Kata sandi' })).toBeVisible();
  });

  test('keeps magic link available through the passwordless option', async ({ page }) => {
    const email = uniqueEmail('magic-alt');
    const message = await loginWithMagicLink(page, email, '/studio/new');
    expect(message.url).toContain('/api/auth/magic-link/verify?token=');
    await expect(page).toHaveURL(/\/studio\/new$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mulai aplikasi baru' })).toBeVisible();
  });

  test('preserves a safe next path through password sign-in', async ({ page }) => {
    const account = uniquePasswordAccount('next');
    await signUpWithPassword(page, account);
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Keluar' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto('/studio/new?template=intake-klien');
    await expect(page).toHaveURL(/\/login\?next=%2Fstudio%2Fnew%3Ftemplate%3Dintake-klien$/);
    await expect(page.locator('input[name="next"]').first()).toHaveValue(
      '/studio/new?template=intake-klien',
    );
    await page.locator('#signin-email').fill(account.email);
    await page.locator('#signin-password').fill(account.password);
    await page
      .locator('form')
      .filter({ has: page.locator('#signin-password') })
      .getByRole('button', { name: 'Masuk', exact: true })
      .click();
    await expect(page).toHaveURL(/\/studio\/new\?template=intake-klien$/);
  });
});
