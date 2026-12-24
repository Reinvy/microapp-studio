import { expect, test } from '@playwright/test';
import {
  clearRateLimits,
  createAppFromTemplate,
  createBlankApp,
  emailOutboxDir,
  loginWithMagicLink,
  uniqueEmail,
} from './helpers';

test.describe('authentication and Studio', () => {
  test('magic link login, session cookie attributes, auth gates, sign out, and invalid link page', async ({
    page,
  }) => {
    const email = uniqueEmail('login');
    await page.goto('/studio');
    await expect(page).toHaveURL(/\/login\?next=%2Fstudio$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Masuk ke Studio' })).toBeVisible();
    const nextValue = await page.locator('input[name="next"]').first().inputValue();
    expect(nextValue).toBe('/studio');
    expect(emailOutboxDir().length).toBeGreaterThan(0);

    await page.goto('/studio/new?template=intake-klien');
    await expect(page).toHaveURL(/\/login\?next=%2Fstudio%2Fnew%3Ftemplate%3Dintake-klien$/);
    expect(await page.locator('input[name="next"]').first().inputValue()).toBe(
      '/studio/new?template=intake-klien',
    );

    await page.goto('/settings');
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
    expect(await page.locator('input[name="next"]').first().inputValue()).toBe('/settings');

    await clearRateLimits();
    await page.goto('/login');
    await page.getByRole('button', { name: 'Masuk dengan tautan email' }).click();
    await page.locator('#login-email').fill('bukan-email');
    await page.getByRole('button', { name: 'Kirim tautan masuk' }).click();
    await expect(page.getByText('Masukkan alamat email yang valid.').first()).toBeVisible();

    const message = await loginWithMagicLink(page, email, '/studio');
    expect(message.to).toBe(email);
    expect(message.url).toContain('/api/auth/magic-link/verify?token=');
    expect(Number.isNaN(Date.parse(message.createdAt))).toBe(false);
    await expect(page).toHaveURL(/\/studio$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Aplikasi Anda' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Belum ada aplikasi' })).toBeVisible();

    const cookies = await page.context().cookies();
    const sessionCookie = cookies.find((cookie) => cookie.name.includes('session_token'));
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);
    expect(sessionCookie?.sameSite).toBe('Lax');
    expect(sessionCookie?.secure).toBe(true);

    await page.goto('/login');
    await expect(page).toHaveURL(/\/studio$/);

    await page.goto('/settings');
    await page.getByRole('button', { name: 'Keluar' }).click();
    await expect(page).toHaveURL(/\/login$/);
    const cookiesAfter = await page.context().cookies();
    expect(cookiesAfter.some((cookie) => cookie.name.includes('session_token'))).toBe(false);

    await page.goto('/studio');
    await expect(page).toHaveURL(/\/login\?next=%2Fstudio$/);

    const usedLinkResponse = await page.goto(message.url);
    expect(usedLinkResponse?.status()).toBe(200);
    await expect(page).toHaveURL(/\/login\?status=invalid/);
    await expect(page.getByText('Tautan tidak dapat dipakai')).toBeVisible();
    await expect(
      page.getByText('Tautan masuk ini sudah kedaluwarsa atau pernah dipakai.'),
    ).toBeVisible();
    await expect(page.locator('#signin-email')).toBeVisible();
  });

  test('create from template and blank, reload draft, app settings rename theme and delete', async ({
    page,
  }) => {
    const email = uniqueEmail('apps');
    await loginWithMagicLink(page, email);
    await expect(page).toHaveURL(/\/studio$/);

    await page.getByRole('link', { name: 'Aplikasi baru' }).click();
    await expect(page).toHaveURL(/\/studio\/new$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mulai aplikasi baru' })).toBeVisible();
    await expect(page.getByRole('radio', { name: /Intake Klien/ })).toBeVisible();
    await expect(page.getByRole('radio', { name: /Kalender Acara/ })).toBeVisible();

    await page.goto('/studio/new?template=intake-klien');
    await expect(page.getByRole('heading', { level: 2, name: 'Intake Klien' }).first()).toBeVisible();
    await expect(page.getByRole('radio', { name: /Intake Klien/ })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Buat dari template' })).toBeVisible();

    const unknownTemplate = await page.goto('/studio/new?template=tidak-ada');
    expect(unknownTemplate?.status()).toBe(404);

    const templateAppId = await createAppFromTemplate(page, 'intake-klien');
    await expect(page).toHaveURL(new RegExp(`/studio/${templateAppId}$`));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Intake Klien' }).first(),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ceritakan kebutuhan Anda' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Ceritakan kebutuhan Anda' })).toBeVisible();

    const blankAppId = await createBlankApp(page);
    await expect(page).toHaveURL(new RegExp(`/studio/${blankAppId}$`));
    await expect(page.getByLabel('Nama aplikasi')).toHaveValue('Aplikasi baru');
    await expect(page.getByRole('heading', { name: 'Halaman 1' }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Halaman 1' }).first()).toBeVisible();

    await page.goto('/studio');
    await expect(page.getByRole('heading', { level: 1, name: 'Aplikasi Anda' })).toBeVisible();
    const appItems = page.locator('ul[aria-label="Daftar aplikasi"] > li');
    await expect(appItems).toHaveCount(2);
    await expect(appItems.first()).toContainText('Aplikasi baru');
    await expect(appItems.nth(1)).toContainText('Intake Klien');
    await expect(appItems.first()).toContainText('Draft');
    await expect(appItems.first()).toContainText('0 rekaman');

    await page.goto(`/studio/${blankAppId}/settings`);
    await expect(page.getByRole('heading', { level: 1, name: 'Pengaturan aplikasi' })).toBeVisible();
    await page.locator('#app-name').fill('Toko Baru');
    await page.getByRole('button', { name: 'Simpan nama' }).click();
    await expect(page.getByText('Perubahan tersimpan.').first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Pengaturan aplikasi' })).toBeVisible();
    await expect(page.getByText('Toko Baru').first()).toBeVisible();
    await expect(page.getByText('Aplikasi ini belum diterbitkan.')).toBeVisible();

    await page.getByLabel('Moss').check();
    await page.getByRole('button', { name: 'Simpan tema' }).click();
    await expect(page.getByText('Perubahan tersimpan.').first()).toBeVisible();
    await page.reload();
    await page.goto(`/studio/${blankAppId}`);
    await expect(page.locator('[data-theme="moss"]').first()).toBeVisible();
    await expect(page.getByLabel('Nama aplikasi')).toHaveValue('Toko Baru');

    await page.goto(`/studio/${blankAppId}/settings`);
    const confirmName = page.getByLabel('Ketik nama aplikasi untuk konfirmasi');
    await confirmName.fill('Salah');
    await expect(page.getByText('Nama aplikasi tidak cocok.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hapus aplikasi permanen' })).toBeDisabled();
    const stillThere = await page.goto(`/studio/${blankAppId}`);
    expect(stillThere?.status()).toBe(200);

    await page.goto(`/studio/${blankAppId}/settings`);
    await page.getByLabel('Ketik nama aplikasi untuk konfirmasi').fill('Toko Baru');
    await expect(page.getByRole('button', { name: 'Hapus aplikasi permanen' })).toBeEnabled();
    await page.getByRole('button', { name: 'Hapus aplikasi permanen' }).click();
    await expect(page).toHaveURL(/\/studio$/);
    await expect(page.locator('li', { hasText: 'Toko Baru' })).toHaveCount(0);
    const deletedEditor = await page.goto(`/studio/${blankAppId}`);
    expect(deletedEditor?.status()).toBe(404);
    const deletedSettings = await page.goto(`/studio/${blankAppId}/settings`);
    expect(deletedSettings?.status()).toBe(404);

    await page.goto(`/studio/${templateAppId}`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Intake Klien' }).first(),
    ).toBeVisible();
  });

  test('account settings persist profile and theme, support system color scheme, sign out, and delete account', async ({
    page,
  }) => {
    const email = uniqueEmail('account');
    await loginWithMagicLink(page, email);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 1, name: 'Pengaturan akun' })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();

    await page.getByLabel('Nama (opsional)').fill('Nama E2E');
    await page.getByRole('button', { name: 'Simpan profil' }).click();
    await expect(page.getByText('Profil tersimpan.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Nama (opsional)')).toHaveValue('Nama E2E');

    await page.getByLabel('Gelap').check();
    await page.getByRole('button', { name: 'Simpan tema' }).click();
    await expect(page.getByText('Tema Studio tersimpan.').first()).toBeVisible();
    await expect
      .poll(async () =>
        page.evaluate(() => document.querySelector('[data-theme]')?.getAttribute('data-theme')),
      )
      .toBe('dark');
    const darkBackground = await page.evaluate(
      () => getComputedStyle(document.querySelector('[data-theme]') as HTMLElement).backgroundColor,
    );
    expect(darkBackground).toBe('rgb(23, 19, 15)');
    await page.reload();
    expect(
      await page.evaluate(() => document.querySelector('[data-theme]')?.getAttribute('data-theme')),
    ).toBe('dark');

    await page.getByLabel('Ikuti sistem').check();
    await page.getByRole('button', { name: 'Simpan tema' }).click();
    await expect(page.getByText('Tema Studio tersimpan.').first()).toBeVisible();
    await expect
      .poll(async () =>
        page.evaluate(() => document.querySelector('[data-theme]')?.getAttribute('data-theme')),
      )
      .toBe('system');

    await page.emulateMedia({ colorScheme: 'light' });
    expect(
      await page.evaluate(
        () => getComputedStyle(document.querySelector('[data-theme]') as HTMLElement).backgroundColor,
      ),
    ).toBe('rgb(255, 247, 232)');
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(
      await page.evaluate(
        () => getComputedStyle(document.querySelector('[data-theme]') as HTMLElement).backgroundColor,
      ),
    ).toBe('rgb(23, 19, 15)');
    await page.reload();
    expect(
      await page.evaluate(() => document.querySelector('[data-theme]')?.getAttribute('data-theme')),
    ).toBe('system');

    await page.getByRole('button', { name: 'Keluar' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/studio');
    await expect(page).toHaveURL(/\/login\?next=%2Fstudio$/);

    await loginWithMagicLink(page, email);
    await page.goto('/settings');
    const deleteButton = page.getByRole('button', { name: 'Hapus akun permanen' });
    const confirmInput = page.getByLabel('Ketik email akun untuk konfirmasi');
    await confirmInput.fill('wrong@example.com');
    await expect(page.getByText('Email tidak cocok.').first()).toBeVisible();
    await expect(deleteButton).toBeDisabled();
    const stillAccount = await page.goto('/settings');
    expect(stillAccount?.status()).toBe(200);

    await page.getByLabel('Ketik email akun untuk konfirmasi').fill(email);
    await expect(page.getByRole('button', { name: 'Hapus akun permanen' })).toBeEnabled();
    await page.getByRole('button', { name: 'Hapus akun permanen' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/studio');
    await expect(page).toHaveURL(/\/login\?next=%2Fstudio$/);
  });
});
