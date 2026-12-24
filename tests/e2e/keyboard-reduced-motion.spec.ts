import { expect, test } from '@playwright/test';
import { copy } from '@/lib/copy';
import { createBlankApp, loginWithMagicLink, uniqueEmail } from './helpers';

test.describe('keyboard shortcuts and reduced motion', () => {
  test('keyboard-only magic link form submits and exposes the success state', async ({ page }) => {
    await page.goto('/login');
    const email = uniqueEmail('keyboard-login');
    const toggle = page.getByRole('button', { name: 'Masuk dengan tautan email' });
    await toggle.focus();
    await page.keyboard.press('Enter');
    const input = page.locator('#login-email');
    await input.focus();
    await page.keyboard.type(email);
    await page.keyboard.press('Enter');
    await expect(page.getByText(copy.passwordAuth.magicLinkSuccessTitle)).toBeVisible();
    await expect(page.getByText(copy.passwordAuth.magicLinkSuccessBody).first()).toBeVisible();
  });

  test('focus is visible with 2px outline and 2px offset and zoom 200% does not clip public pages', async ({
    page,
  }) => {
    await page.goto('/login');
    const email = page.locator('#signin-email');
    await email.focus();
    const focusStyle = await email.evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: style.outlineWidth, offset: style.outlineOffset, style: style.outlineStyle };
    });
    expect(focusStyle.style).not.toBe('none');
    expect(focusStyle.width).toBe('2px');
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
    const appId = await createBlankApp(page);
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
    expect(nameFocus.width).toBe('2px');
    expect(nameFocus.offset).toBe('1px');

    const status = page.locator('header').getByRole('status');
    const canvas = page.locator('[data-canvas-artboard="true"]');

    await nameInput.fill('Sebelum');
    await expect(status).toHaveText('Tersimpan', { timeout: 5_000 });
    await page.waitForTimeout(800);

    await nameInput.fill('Sesudah');
    await canvas.click({ position: { x: 8, y: 8 } });
    await page.keyboard.press('Control+z');
    await expect(nameInput).toHaveValue('Sebelum');

    await page.keyboard.press('Control+Shift+Z');
    await expect(nameInput).toHaveValue('Sesudah');

    await nameInput.fill('Paksa Simpan');
    await canvas.click({ position: { x: 8, y: 8 } });
    await page.keyboard.press('Control+s');
    await expect(status).toHaveText('Tersimpan', { timeout: 5_000 });
    await page.reload();
    await expect(page.getByLabel('Nama aplikasi')).toHaveValue('Paksa Simpan');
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
