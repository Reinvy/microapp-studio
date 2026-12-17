import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loginWithMagicLink, uniqueEmail } from './helpers';

const ROUTES = ['/templates', '/templates/intake-klien', '/login'];
const STUDIO_ROUTES = ['/studio', '/studio/new', '/settings'];

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test.describe(`accessibility ${viewport.width}px`, () => {
    test.use({ viewport });

    for (const route of ROUTES) {
      test(`${route} has zero critical or serious axe violations`, async ({ page }) => {
        await page.goto(route);
        await page.evaluate(() => document.fonts.ready);
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        const severe = results.violations.filter(
          (violation) => violation.impact === 'critical' || violation.impact === 'serious',
        );
        expect(severe, JSON.stringify(severe, null, 2)).toEqual([]);
      });
    }

    test('authenticated Studio routes have zero critical or serious axe violations', async ({
      page,
    }) => {
      await loginWithMagicLink(page, uniqueEmail('axe'));
      for (const route of STUDIO_ROUTES) {
        await page.goto(route);
        await page.evaluate(() => document.fonts.ready);
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        const severe = results.violations.filter(
          (violation) => violation.impact === 'critical' || violation.impact === 'serious',
        );
        expect(severe, `${route}: ${JSON.stringify(severe, null, 2)}`).toEqual([]);
      }
    });
    test('create editor initial page has zero critical or serious axe violations', async ({
      page,
    }) => {
      await loginWithMagicLink(page, uniqueEmail('axe-editor'));
      await page.goto('/studio/new');
      await page.getByRole('button', { name: 'Mulai kosong' }).click();
      await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
      await page.evaluate(() => document.fonts.ready);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const severe = results.violations.filter(
        (violation) => violation.impact === 'critical' || violation.impact === 'serious',
      );
      expect(severe, JSON.stringify(severe, null, 2)).toEqual([]);
    });
  });
}

test.describe('editor accessibility 768px', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test('editor has zero critical or serious axe violations at tablet width', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('axe-editor-tablet'));
    await page.goto('/studio/new');
    await page.getByRole('button', { name: 'Mulai kosong' }).click();
    await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const severe = results.violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious',
    );
    expect(severe, JSON.stringify(severe, null, 2)).toEqual([]);

    await page.getByRole('button', { name: 'Atur', exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    const sheetResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const severeSheet = sheetResults.violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious',
    );
    expect(severeSheet, JSON.stringify(severeSheet, null, 2)).toEqual([]);
  });
});
