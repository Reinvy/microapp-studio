import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { copy, interpolate } from '@/lib/copy';
import {
  appRecordCount,
  createAppFromTemplate,
  createBlankApp,
  loginWithMagicLink,
  uniqueEmail,
} from './helpers';

function statusLocator(page: Page) {
  return page.locator('header').getByRole('status');
}

async function waitSaved(page: Page): Promise<void> {
  await expect(statusLocator(page)).toHaveText('Tersimpan', { timeout: 8_000 });
}

function artboard(page: Page) {
  return page.locator('[data-canvas-artboard="true"]');
}

async function selectPageSettings(page: Page): Promise<void> {
  await artboard(page).click({ position: { x: 4, y: 4 } });
}

async function insertComponentFromPalette(page: Page, description: string): Promise<void> {
  const palette = page.getByTestId('palette-panel');
  await palette.locator('button').filter({ hasText: description }).first().click();
}

test.describe('v5 canvas editor', () => {
  test('shell, inline name, device toggle, and responsive panels', async ({ page }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-shell'));
    await createBlankApp(page);

    await expect(page.getByRole('link', { name: 'Kembali ke Studio' })).toBeVisible();
    const nameInput = page.getByLabel('Nama aplikasi');
    await expect(nameInput).toHaveValue('Aplikasi baru');
    await expect(statusLocator(page)).toHaveText('Tersimpan');
    await expect(page.getByRole('button', { name: 'Pratinjau', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Terbitkan', exact: true })).toBeVisible();

    const desktop = page.getByRole('button', { name: 'Desktop 1280', exact: true });
    const phone = page.getByRole('button', { name: 'Ponsel 390', exact: true });
    await expect(desktop).toHaveAttribute('aria-pressed', 'true');
    await phone.click();
    await expect(phone).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(async () => Math.round((await artboard(page).boundingBox())?.width ?? 0))
      .toBe(390);
    await desktop.click();
    await expect(desktop).toHaveAttribute('aria-pressed', 'true');

    await nameInput.fill('Toko Andalan');
    await selectPageSettings(page);
    await waitSaved(page);
    await page.reload();
    await expect(page.getByLabel('Nama aplikasi')).toHaveValue('Toko Andalan');

    const inspector = page.locator('aside[aria-label="Atur"]');
    await expect(inspector).toBeVisible();
    await expect(page.getByLabel('Cari komponen atau pola')).toBeVisible();

    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(inspector).toBeHidden();
    await page.getByRole('button', { name: 'Buka panel Atur', exact: true }).click();
    const inspectorDialog = page.getByRole('dialog', { name: 'Atur' });
    await expect(inspectorDialog).toBeVisible();
    await expect(inspectorDialog.getByText(copy.canvas.inspector.emptyTitle)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(inspectorDialog).toBeHidden();

    await page.getByRole('button', { name: 'Lapisan', exact: true }).click();
    const leftDialog = page.getByRole('dialog', { name: copy.canvas.topbar.mobilePanelLabel });
    await expect(leftDialog).toBeVisible();
    await expect(leftDialog.getByRole('button', { name: 'Tambah halaman', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(leftDialog).toBeHidden();

    await page.setViewportSize({ width: 390, height: 844 });
    for (const label of ['Buka panel Sisip', 'Lapisan', 'Buka panel Atur', 'Koleksi data']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Buka panel Sisip', exact: true }).click();
    await expect(leftDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(leftDialog).toBeHidden();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('inserts a component from the palette, edits content with autosave, and persists after reload', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-insert'));
    await createBlankApp(page);
    const inspector = page.locator('aside[aria-label="Atur"]');

    await expect(inspector.getByLabel('Judul dokumen halaman')).toBeVisible();
    await inspector.getByLabel('Judul dokumen halaman').fill('Beranda');
    await waitSaved(page);

    await insertComponentFromPalette(page, copy.canvas.componentDescriptions.heading);
    await expect(inspector.getByLabel('Teks judul')).toBeVisible();
    await inspector.getByLabel('Teks judul').fill('Panduan Acara');
    await expect(
      artboard(page).getByRole('heading', { name: 'Panduan Acara' }),
    ).toBeVisible();
    await waitSaved(page);

    await page.reload();
    await expect(
      artboard(page).getByRole('heading', { name: 'Panduan Acara' }),
    ).toBeVisible();

    await page.getByRole('button', { name: copy.canvas.layers.tabLabel, exact: true }).click();
    const layers = page.getByTestId('layers-panel');
    await expect(layers.getByRole('button', { name: 'Tambah halaman', exact: true })).toBeVisible();
    await layers.getByRole('button', { name: 'Tambah halaman', exact: true }).click();
    await waitSaved(page);
    await expect(
      artboard(page).getByRole('heading', { name: 'Halaman 2' }).first(),
    ).toBeVisible();
    await page.reload();
    await expect(
      artboard(page).getByRole('heading', { name: 'Halaman 1' }).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: copy.canvas.layers.tabLabel, exact: true }).click();
    await expect(
      page.getByTestId('layers-panel').getByRole('button', { name: /^Halaman 2/ }).first(),
    ).toBeVisible();
  });

  test('manages collections, binds a form, and blocks publish on broken references', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-collections'));
    await createBlankApp(page);

    await page.getByRole('button', { name: copy.canvas.dataPanel.tabLabel, exact: true }).click();
    const collections = page.getByTestId('collections-panel');
    await expect(collections.getByText(copy.editor.collections.noCollections)).toBeVisible();
    await collections.getByRole('button', { name: 'Tambah koleksi', exact: true }).click();
    await collections.getByLabel('Nama koleksi').fill('Peserta');
    await collections.getByLabel('Dapat dibaca publik').check();
    await expect(collections.getByText(copy.canvas.dataPanel.publicReadWarningOn)).toBeVisible();

    await collections.getByRole('button', { name: 'Tambah bidang', exact: true }).click();
    await expect(collections.getByLabel('Label bidang')).toHaveCount(4);
    await collections.getByLabel('Label bidang').nth(3).fill('Kategori');
    // Combobox pertama adalah pilihan tipe untuk bidang baru; combobox bidang ke-4 ada di indeks 4.
    await collections.getByLabel('Tipe bidang').nth(4).selectOption('select');
    await collections.getByText(copy.canvas.dataPanel.fieldDetailsLabel).last().click();
    await collections.getByLabel('Opsi pilihan (satu per baris)').fill('Ya\nTidak');
    await expect(collections.getByText('Isi 1–50 opsi unik, masing-masing 1–60 karakter.')).toBeHidden();

    await page.getByRole('button', { name: copy.canvas.palette.tabLabel, exact: true }).click();
    await insertComponentFromPalette(page, copy.canvas.componentDescriptions.form);
    await expect(artboard(page).getByLabel('Nama lengkap')).toBeVisible();
    await expect(artboard(page).getByLabel('Kategori')).toBeVisible();
    await waitSaved(page);

    await page.getByRole('button', { name: copy.canvas.dataPanel.tabLabel, exact: true }).click();
    await collections.getByRole('button', { name: 'Buka koleksi Peserta' }).click();
    await collections.getByRole('button', { name: 'Hapus koleksi', exact: true }).click();
    const deleteDialog = page.getByRole('dialog', { name: 'Hapus koleksi "Peserta"?' });
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole('button', { name: 'Ya, hapus', exact: true }).click();
    await expect(deleteDialog).toBeHidden();
    await waitSaved(page);

    await page.getByRole('button', { name: 'Terbitkan', exact: true }).click();
    const review = page.getByRole('dialog', { name: copy.canvas.publish.sheetTitle });
    await expect(review).toBeVisible();
    await expect(
      review.getByText(interpolate(copy.canvas.publish.validationHeading, { count: 1 })),
    ).toBeVisible();
    const issue = review.locator('[data-review-issue]').first();
    await expect(issue).toContainText(copy.render.validation.missingCollection);
    await expect(
      review.getByRole('button', { name: copy.canvas.publish.submit, exact: true }),
    ).toBeDisabled();

    await issue.click();
    await expect(review).toBeHidden();
    const inspector = page.locator('aside[aria-label="Atur"]');
    await expect(
      inspector.getByText(copy.render.validation.missingCollection).first(),
    ).toBeVisible();
  });

  test('conflict on concurrent tab shows banner, blocks publish, and reloads latest draft', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-conflict'));
    const appId = await createBlankApp(page);
    const appUrl = `/studio/${appId}`;
    const secondPage = await page.context().newPage();
    await secondPage.goto(appUrl);
    await expect(secondPage.getByLabel('Nama aplikasi')).toHaveValue('Aplikasi baru');

    await page.locator('aside[aria-label="Atur"]').getByLabel('Judul dokumen halaman').fill('Tab Pertama');
    await waitSaved(page);

    const secondInspector = secondPage.locator('aside[aria-label="Atur"]');
    await secondInspector.getByLabel('Judul dokumen halaman').fill('Tab Kedua');
    await expect(statusLocator(secondPage)).toHaveText(copy.canvas.topbar.conflict, {
      timeout: 8_000,
    });
    await expect(
      secondPage.getByText(copy.canvas.topbar.conflictBannerTitle, { exact: false }).first(),
    ).toBeVisible();

    await secondPage.getByRole('button', { name: 'Terbitkan', exact: true }).click();
    const blockedReview = secondPage.getByRole('dialog', { name: copy.canvas.publish.sheetTitle });
    await expect(blockedReview).toBeVisible();
    await expect(
      blockedReview.getByText(copy.canvas.publish.saveBeforePublishFailed).first(),
    ).toBeVisible();
    await blockedReview.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(blockedReview).toBeHidden();

    await secondPage
      .getByRole('button', { name: copy.canvas.topbar.loadLatest, exact: true })
      .click();
    const confirmDialog = secondPage.getByRole('dialog', {
      name: copy.canvas.topbar.conflictReloadTitle,
    });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog
      .getByRole('button', { name: copy.canvas.topbar.confirmLoadLatest, exact: true })
      .click();
    await expect(confirmDialog).toBeHidden();
    await expect(statusLocator(secondPage)).toHaveText('Tersimpan');
    await expect(
      secondPage.getByText(copy.canvas.topbar.conflictBannerTitle, { exact: false }).first(),
    ).toBeHidden();
    await expect(secondInspector.getByLabel('Judul dokumen halaman')).toHaveValue('Tab Pertama');

    await secondPage.reload();
    await expect(
      secondPage.locator('aside[aria-label="Atur"]').getByLabel('Judul dokumen halaman'),
    ).toHaveValue('Tab Pertama');
    await secondPage.close();
  });

  test('preview submits forms and navigates pages locally without writing records', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-preview'));
    const appId = await createAppFromTemplate(page, 'intake-klien');
    await page.getByRole('button', { name: 'Ponsel 390', exact: true }).click();
    await waitSaved(page);

    let actionRequests = 0;
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.headers()['next-action']) {
        actionRequests += 1;
      }
    });

    await page.getByTestId('preview-toggle').click();
    await expect(page.getByText(copy.canvas.topbar.previewBanner).first()).toBeVisible();
    await expect(page.locator('aside[aria-label="Atur"]')).toBeHidden();

    await page.getByLabel('Nama lengkap', { exact: true }).fill('Budi');
    await page.getByLabel('Email', { exact: true }).fill('budi@example.test');
    await page.getByLabel('Jenis layanan', { exact: true }).selectOption({ label: 'Situs web' });
    await page.getByRole('button', { name: 'Kirim permintaan', exact: true }).click();
    await expect(page.getByText('Permintaan Anda sudah kami terima')).toBeVisible();
    expect(actionRequests).toBe(0);
    expect(await appRecordCount(appId)).toBe(0);

    await page
      .getByRole('link', { name: 'Apa yang terjadi setelah ini?' })
      .click();
    await expect(
      artboard(page).getByRole('heading', { name: 'Langkah Berikutnya' }).first(),
    ).toBeVisible();
    expect(page.url()).toContain(`/studio/${appId}`);
    expect(actionRequests).toBe(0);
    expect(await appRecordCount(appId)).toBe(0);

    await page.getByRole('button', { name: copy.canvas.topbar.exitPreview, exact: true }).click();
    await expect(page.getByText(copy.canvas.topbar.previewBanner)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Pratinjau', exact: true })).toBeVisible();
    await expect(
      artboard(page).getByRole('heading', { name: 'Intake Klien' }).first(),
    ).toBeVisible();
    expect(actionRequests).toBe(0);
  });
});
