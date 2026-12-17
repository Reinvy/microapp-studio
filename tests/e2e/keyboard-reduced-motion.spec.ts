import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { copy } from '@/lib/copy';
import { loginWithMagicLink, uniqueEmail } from './helpers';

async function createBlankApp(page: Page): Promise<void> {
  await page.goto('/studio/new');
  await page.getByRole('button', { name: 'Mulai kosong' }).click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
}

test.describe('keyboard shortcuts and reduced motion', () => {
  test('keyboard-only login form submits and exposes the success state', async ({ page }) => {
    await page.goto('/login');
    const email = uniqueEmail('keyboard-login');
    const input = page.getByLabel('Email');
    await input.focus();
    await page.keyboard.type(email);
    await page.keyboard.press('Enter');
    await expect(page.getByText(copy.login.successTitle)).toBeVisible();
    await expect(page.getByText(copy.login.successBody)).toBeVisible();
  });

  test('focus is visible at 3px with 2px offset and zoom 200% does not clip public pages', async ({
    page,
  }) => {
    await page.goto('/login');
    const email = page.getByLabel('Email');
    await email.focus();
    const focusStyle = await email.evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: style.outlineWidth, offset: style.outlineOffset, style: style.outlineStyle };
    });
    expect(focusStyle.style).not.toBe('none');
    expect(focusStyle.width).toBe('3px');
    expect(focusStyle.offset).toBe('2px');

    await page.setViewportSize({ width: 720, height: 900 });
    for (const route of ['/', '/templates', '/login', '/privacy', '/terms']) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, route).toBeLessThanOrEqual(1);
    }
  });

  test('studio list, settings, and editor fit at 720px (200% zoom)', async ({ page }) => {
    await page.setViewportSize({ width: 720, height: 900 });
    await loginWithMagicLink(page, uniqueEmail('zoom-studio'));
    for (const route of ['/studio', '/studio/new', '/settings']) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, route).toBeLessThanOrEqual(1);
    }
    await createBlankApp(page);
    const appId = page.url().split('/').pop() ?? '';
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, '/studio/[appId]').toBeLessThanOrEqual(1);
    for (const route of [
      `/studio/${appId}/data`,
      `/studio/${appId}/versions`,
      `/studio/${appId}/settings`,
    ]) {
      await page.goto(route);
      const routeOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(routeOverflow, route).toBeLessThanOrEqual(1);
    }
  });

  test('primary controls meet the 44px touch target at mobile width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    for (const locator of [
      page.getByRole('link', { name: copy.landing.heroPrimary, exact: true }).first(),
      page.getByRole('link', { name: copy.landing.heroSecondary, exact: true }).first(),
      page.getByRole('link', { name: copy.landing.closingPrimary, exact: true }).last(),
      page.getByRole('tab', { name: 'Intake Klien' }),
    ]) {
      const box = await locator.boundingBox();
      expect(box, 'control should have a bounding box').not.toBeNull();
      if (box) expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('undo, redo, and forced save shortcuts work outside editable controls', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('keyboard-editor'));
    await createBlankApp(page);

    const nameInput = page.getByLabel('Nama aplikasi');
    await nameInput.focus();
    const nameFocus = await nameInput.evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: style.outlineWidth, offset: style.outlineOffset, style: style.outlineStyle };
    });
    expect(nameFocus.style).not.toBe('none');
    expect(nameFocus.width).toBe('3px');
    expect(nameFocus.offset).toBe('2px');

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

    test('editor controls have no transition duration and keep state visible', async ({ page }) => {
      await loginWithMagicLink(page, uniqueEmail('reduced-motion'));
      await createBlankApp(page);
      const publish = page.getByRole('button', { name: 'Terbitkan', exact: true });
      const duration = await publish.evaluate((element) => getComputedStyle(element).transitionDuration);
      expect(duration).toBe('0s');
      const token = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--duration-control').trim(),
      );
      expect(token).toBe('0s');
      await expect(publish).toBeVisible();
      await expect(publish).toBeEnabled();
    });
  });
});
