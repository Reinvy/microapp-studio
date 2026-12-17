import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { loginWithMagicLink, uniqueEmail } from './helpers';

async function createBlankApp(page: Page): Promise<void> {
  await page.goto('/studio/new');
  await page.getByRole('button', { name: 'Mulai kosong' }).click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
}

test.describe('keyboard shortcuts and reduced motion', () => {
  test('undo, redo, and forced save shortcuts work outside editable controls', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('keyboard-editor'));
    await createBlankApp(page);

    const structure = page.locator('aside[aria-label="Struktur"]');
    await structure.getByRole('button', { name: 'Tambah blok', exact: true }).click();
    await structure.getByRole('button', { name: 'Judul', exact: true }).click();

    const textInput = page.getByLabel('Teks judul');
    await textInput.fill('Sebelum');
    const status = page.locator('header').getByRole('status');
    await expect(status).toHaveText('Tersimpan', { timeout: 5_000 });

    await textInput.fill('Sesudah');
    await structure.getByRole('heading', { name: 'Halaman' }).click();
    await page.keyboard.press('Control+z');
    await expect(page.getByRole('heading', { level: 2, name: 'Sebelum' })).toBeVisible();
    await expect(textInput).toHaveValue('Sebelum');

    await page.keyboard.press('Control+Shift+Z');
    await expect(page.getByRole('heading', { level: 2, name: 'Sesudah' })).toBeVisible();
    await expect(textInput).toHaveValue('Sesudah');

    await textInput.fill('Paksa Simpan');
    await structure.getByRole('heading', { name: 'Halaman' }).click();
    await expect(status).toHaveText('Menyimpan…');
    await page.keyboard.press('Control+s');
    await expect(status).toHaveText('Tersimpan', { timeout: 1_500 });
    await page.reload();
    await expect(page.getByRole('heading', { level: 2, name: 'Paksa Simpan' })).toBeVisible();
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('editor controls have no transition duration', async ({ page }) => {
      await loginWithMagicLink(page, uniqueEmail('reduced-motion'));
      await createBlankApp(page);
      const duration = await page
        .getByRole('button', { name: 'Terbitkan', exact: true })
        .evaluate((element) => getComputedStyle(element).transitionDuration);
      expect(duration).toBe('0s');
    });
  });
});
