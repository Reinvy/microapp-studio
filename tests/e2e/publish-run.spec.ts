import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  appRecordCount,
  closePublishReview,
  createAppFromTemplate,
  latestAppRecord,
  loginWithMagicLink,
  publishEditorApp,
  uniqueEmail,
} from './helpers';
import { copy, interpolate } from '@/lib/copy';

async function openCollectionsManager(page: Page) {
  await page.getByRole('button', { name: 'Data', exact: true }).click();
  const panel = page.locator('[data-testid="collections-panel"]');
  await expect(panel).toBeVisible();
  return panel;
}

async function waitSaved(page: Page): Promise<void> {
  await expect(page.locator('header').getByRole('status')).toHaveText('Tersimpan', {
    timeout: 8_000,
  });
}

test.describe('publish and public runtime', () => {
  test('review, slug, loading, publish result, copy/open, public navigation, form validation and submission', async ({
    page,
    browser,
  }) => {
    const ownerEmail = uniqueEmail('publish-owner');
    await loginWithMagicLink(page, ownerEmail);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const appId = await createAppFromTemplate(page, 'intake-klien');

    const collections = await openCollectionsManager(page);
    await collections.getByRole('button', { name: 'Buka koleksi Intake Klien' }).click();
    await collections.getByLabel('Dapat dibaca publik').check();
    await expect(collections.getByText(copy.canvas.dataPanel.publicReadWarningOn)).toBeVisible();
    await waitSaved(page);

    await page.getByRole('button', { name: 'Terbitkan', exact: true }).click();
    const review = page.getByRole('dialog', { name: 'Tinjau & terbitkan' });
    await expect(review).toBeVisible();
    const slugInput = review.locator('#publish-slug-input');
    await expect(slugInput).toHaveValue('intake-klien');
    await expect(slugInput).not.toHaveAttribute('readonly', '');
    await expect(review.getByText(copy.canvas.publish.publicReadHeading)).toBeVisible();
    await expect(review.getByText('Intake Klien').first()).toBeVisible();
    await expect(review.getByText(copy.canvas.publish.validationReady)).toBeVisible();

    const publishButton = review.getByRole('button', {
      name: copy.canvas.publish.submit,
      exact: true,
    });
    await slugInput.fill('studio');
    await publishButton.click();
    await expect(review.getByText(copy.publish.slugReserved)).toBeVisible();
    await slugInput.fill('Bad Slug');
    await publishButton.click();
    await expect(review.getByText(copy.publish.slugInvalid)).toBeVisible();
    await slugInput.fill('intake-klien-demo');

    let publishPosts = 0;
    await page.route('**/*', async (route) => {
      if (route.request().method() === 'POST') {
        publishPosts += 1;
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
      await route.continue();
    });
    await publishButton.click();
    const publishingButton = review.getByRole('button', {
      name: copy.canvas.publish.publishing,
      exact: true,
    });
    await expect(publishingButton).toBeDisabled();
    await expect(publishingButton).toHaveAttribute('data-loading', 'true');
    await expect(review.getByText(copy.canvas.publish.successTitle)).toBeVisible({
      timeout: 8_000,
    });
    await page.unroute('**/*');
    expect(publishPosts).toBeGreaterThanOrEqual(1);

    const origin = new URL(page.url()).origin;
    await expect(review.locator('input[data-public-url]')).toHaveValue(
      `${origin}/a/intake-klien-demo`,
    );
    await expect(
      review.getByRole('link', { name: copy.canvas.publish.openApp, exact: true }),
    ).toHaveAttribute('href', '/a/intake-klien-demo');
    await expect(
      review.getByRole('link', { name: copy.canvas.publish.viewVersions, exact: true }),
    ).toHaveAttribute('href', `/studio/${appId}/versions`);
    await review.getByRole('button', { name: copy.canvas.publish.copyUrl, exact: true }).click();
    await expect(
      review.getByRole('button', { name: copy.canvas.publish.copied, exact: true }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `${origin}/a/intake-klien-demo`,
    );

    await review.getByRole('button', { name: 'Tutup', exact: true }).click();
    await expect(review).toBeHidden();

    await page.getByRole('button', { name: 'Terbitkan', exact: true }).click();
    await expect(review).toBeVisible();
    const readOnlySlug = review.locator('#publish-slug-input');
    await expect(readOnlySlug).toHaveValue('intake-klien-demo');
    await expect(readOnlySlug).toHaveAttribute('readonly', '');
    await expect(review.getByText(copy.canvas.publish.slugReadonlyHelp)).toBeVisible();
    await review.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(review).toBeHidden();

    const visitorContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const visitor = await visitorContext.newPage();
    const response = await visitor.goto('/a/intake-klien-demo');
    expect(response?.status()).toBe(200);
    expect(response?.headers()['x-robots-tag']).toContain('noindex, nofollow');
    await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
    await expect(visitor.getByRole('heading', { level: 1, name: 'Intake Klien' })).toBeVisible();
    await expect(visitor.getByText(copy.publicApp.attribution).first()).toBeVisible();
    await expect(visitor.getByRole('link', { name: 'Dibuat dengan MicroApp Studio' })).toHaveAttribute(
      'href',
      '/',
    );
    await expect(visitor.locator('body')).not.toContainText(ownerEmail);
    await expect(
      visitor.getByText('Data yang Anda kirim hanya digunakan untuk menindaklanjuti permintaan ini.'),
    ).toBeVisible();

    const nextLink = visitor.getByRole('link', { name: 'Apa yang terjadi setelah ini?' });
    await expect(nextLink).toHaveAttribute('href', '/a/intake-klien-demo/langkah-berikutnya');
    await nextLink.click();
    await expect(visitor).toHaveURL(/\/a\/intake-klien-demo\/langkah-berikutnya$/);
    await expect(
      visitor.getByRole('heading', { level: 1, name: 'Langkah Berikutnya' }),
    ).toBeVisible();
    await visitor.getByRole('link', { name: 'Kembali ke formulir' }).click();
    await expect(visitor).toHaveURL(/\/a\/intake-klien-demo$/);

    expect((await visitor.goto('/a/intake-klien-demo/tidak-ada'))?.status()).toBe(404);
    expect((await visitor.goto('/a/slug-tidak-ada'))?.status()).toBe(404);
    await visitor.goto('/a/intake-klien-demo');

    await visitor.getByRole('button', { name: 'Kirim permintaan', exact: true }).click();
    await expect(visitor.getByLabel('Nama lengkap')).toBeFocused();
    const nameInput = visitor.getByLabel('Nama lengkap');
    await expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    const describedBy = await nameInput.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    await expect(visitor.getByText('Wajib diisi.').first()).toBeVisible();

    await nameInput.fill('Siti Rahma');
    await visitor.getByLabel('Email').fill('siti@example.test');
    await visitor.getByLabel('Jenis layanan').selectOption({ label: 'Situs web' });

    await visitor.evaluate(() => {
      (window as Window & { __marker?: string }).__marker = 'tetap';
    });
    await visitor.route('**/*', async (route) => {
      if (route.request().method() === 'POST') {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      await route.continue();
    });
    await visitor.getByRole('button', { name: 'Kirim permintaan', exact: true }).click();
    const submitting = visitor.getByRole('button', { name: 'Mengirim…', exact: true });
    await expect(submitting).toBeDisabled();
    await expect(
      visitor.getByText('Permintaan Anda sudah kami terima', { exact: true }),
    ).toBeVisible({ timeout: 5_000 });
    await expect(
      visitor.getByText(
        'Terima kasih telah mengisi intake klien. Tim kami akan menghubungi Anda dalam 1–2 hari kerja.',
      ),
    ).toBeVisible();
    expect(visitor.url()).toContain('/a/intake-klien-demo');
    expect(
      await visitor.evaluate(() => (window as Window & { __marker?: string }).__marker),
    ).toBe('tetap');
    await visitor.unroute('**/*');

    expect(await appRecordCount(appId)).toBe(1);
    const stored = await latestAppRecord(appId);
    expect(stored?.collectionKey).toBe('intake_klien');
    expect(stored?.data).toMatchObject({
      nama: 'Siti Rahma',
      email: 'siti@example.test',
      jenis_layanan: 'Situs web',
    });
    await visitorContext.close();
  });

  test('versions page restores draft without changing public and cancels publishing with 404', async ({
    page,
    browser,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('publish-versions'));
    const appId = await createAppFromTemplate(page, 'intake-klien');
    const slug = `versi-flow-${crypto.randomUUID().slice(0, 6)}`;
    await publishEditorApp(page, slug);
    await closePublishReview(page);

    // Edit the H1 heading node directly on the canvas.
    const canvasHeading = page
      .getByTestId('editor-canvas')
      .locator('[data-node-type="heading"]')
      .filter({ hasText: 'Intake Klien' })
      .first();
    await canvasHeading.click();
    const inspector = page.locator('aside[aria-label="Atur"]');
    await expect(inspector.getByLabel('Teks judul')).toBeVisible();
    await inspector.getByLabel('Teks judul').fill('Versi Dua');
    await waitSaved(page);

    await publishEditorApp(page, slug);
    const review = page.getByRole('dialog', { name: 'Tinjau & terbitkan' });
    await expect(
      review.getByText(interpolate(copy.canvas.publish.successBody, { version: 2 })),
    ).toBeVisible();
    await closePublishReview(page);

    const visitorContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const visitor = await visitorContext.newPage();
    await visitor.goto(`/a/${slug}`);
    await expect(visitor.getByRole('heading', { name: 'Versi Dua' }).first()).toBeVisible();

    await page.goto(`/studio/${appId}/versions`);
    await expect(page.getByRole('heading', { level: 1, name: 'Versi aplikasi' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Versi 2' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Versi 1' })).toBeVisible();
    await expect(page.getByText('Terbit saat ini')).toHaveCount(1);

    const versionOne = page.locator('li').filter({ hasText: 'Versi 1' }).last();
    await versionOne.getByRole('button', { name: 'Pulihkan ke draft', exact: true }).click();
    const restoreDialog = page.getByRole('dialog', { name: 'Pulihkan versi 1 ke draft?' });
    await expect(restoreDialog).toBeVisible();
    await restoreDialog.getByRole('button', { name: 'Pulihkan', exact: true }).click();
    await expect(page.getByText('Versi dipulihkan ke draft.')).toBeVisible();
    await expect(restoreDialog).toBeHidden();

    await visitor.reload();
    await expect(visitor.getByRole('heading', { name: 'Versi Dua' }).first()).toBeVisible();

    await page.goto(`/studio/${appId}`);
    await expect(
      page.getByRole('heading', { name: 'Intake Klien' }).first(),
    ).toBeVisible();

    await page.goto(`/studio/${appId}/versions`);
    await page.getByRole('button', { name: 'Batalkan terbit', exact: true }).click();
    const unpublishDialog = page.getByRole('dialog', { name: 'Batalkan publikasi?' });
    await expect(unpublishDialog).toBeVisible();
    await unpublishDialog.getByRole('button', { name: 'Batalkan terbit', exact: true }).click();
    await expect(page.getByText('Publikasi dibatalkan.')).toBeVisible();
    await expect(page.getByText('Draft').first()).toBeVisible();
    await expect(page.getByText('Terbit saat ini')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 3, name: 'Versi 2' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Versi 1' })).toBeVisible();

    expect((await visitor.goto(`/a/${slug}`))?.status()).toBe(404);
    await visitorContext.close();

    await page.goto(`/studio/${appId}`);
    await expect(
      page.getByRole('heading', { name: 'Intake Klien' }).first(),
    ).toBeVisible();
  });
});
