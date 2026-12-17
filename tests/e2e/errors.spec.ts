import { expect, test } from '@playwright/test';
import { copy } from '@/lib/copy';

test.describe('error routes and recovery', () => {
  for (const route of ['/tidak-ada', '/builder', '/apps/lama', '/templates/tidak-ada']) {
    test(`${route} returns Indonesian 404 without redirect`, async ({ page }) => {
      const response = await page.goto(route);
      expect(response?.status()).toBe(404);
      expect(page.url()).toContain(route);
      await expect(page.getByRole('heading', { level: 1, name: copy.errors.notFound.title })).toBeVisible();
      await expect(page.getByText(copy.errors.notFound.body)).toBeVisible();
      await expect(page.getByText(copy.errors.notFound.code, { exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: copy.errors.notFound.home, exact: true })).toHaveAttribute(
        'href',
        '/',
      );
      await expect(
        page.getByRole('link', { name: copy.errors.notFound.templates, exact: true }),
      ).toHaveAttribute('href', '/templates');
    });
  }

  test('error boundary shows an error ID and recovers to the home page', async ({ page }) => {
    const response = await page.goto('/templates?e2eError=1');
    if (response) expect([200, 500]).toContain(response.status());
    const boundary = page.locator('[data-error-boundary="true"]');
    await expect(boundary).toBeVisible();
    await expect(
      boundary.getByRole('heading', { level: 1, name: copy.errors.boundary.title }),
    ).toBeVisible();
    await expect(boundary.getByText(copy.errors.boundary.body)).toBeVisible();
    await expect(boundary.getByText(/ID error/)).toBeVisible();
    await expect(boundary.getByRole('button', { name: copy.errors.boundary.retry })).toBeVisible();
    const homeLink = boundary.getByRole('link', { name: copy.errors.boundary.home });
    await expect(homeLink).toHaveAttribute('href', '/');
    await homeLink.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole('heading', { level: 1, name: copy.landing.heroTitle }),
    ).toBeVisible();
  });
});
