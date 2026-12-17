import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  appRecordCount,
  draftRevision,
  loginWithMagicLink,
  uniqueEmail,
} from './helpers';

async function createBlankApp(page: Page): Promise<string> {
  await page.goto('/studio/new');
  await page.getByRole('button', { name: 'Mulai kosong' }).click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
  return page.url().split('/').pop() ?? '';
}

function statusLocator(page: Page) {
  return page.locator('header').getByRole('status');
}

async function waitSaved(page: Page): Promise<void> {
  await expect(statusLocator(page)).toHaveText('Tersimpan', { timeout: 5_000 });
}

function structurePanel(page: Page) {
  return page.locator('aside[aria-label="Struktur"]');
}

function inspectorPanel(page: Page) {
  return page.locator('aside[aria-label="Atur"]');
}

async function addBlock(page: Page, typeLabel: string): Promise<void> {
  const structure = structurePanel(page);
  await structure.getByRole('button', { name: 'Tambah blok', exact: true }).click();
  await structure.getByRole('button', { name: typeLabel, exact: true }).click();
}

async function selectPage(page: Page, title: string): Promise<void> {
  await structurePanel(page)
    .locator('button[aria-pressed]:not([aria-label])')
    .filter({ hasText: title })
    .first()
    .click();
}

async function selectBlock(page: Page, position: number): Promise<void> {
  await structurePanel(page)
    .locator(`button[aria-pressed][aria-label^="Pilih blok ${position}:"]`)
    .click();
}

test.describe('editor', () => {
  test('shell, inline name, device toggle, and responsive panels', async ({ page }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-shell'));
    await createBlankApp(page);

    await expect(page.getByRole('link', { name: 'Kembali ke Studio' })).toBeVisible();
    const nameInput = page.getByLabel('Nama aplikasi');
    await expect(nameInput).toHaveValue('Aplikasi baru');
    await expect(statusLocator(page)).toHaveText('Tersimpan');
    await expect(page.getByRole('button', { name: 'Pratinjau', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Terbitkan', exact: true })).toBeVisible();

    const stage = page.locator('[data-device]');
    await expect(stage).toHaveAttribute('data-device', 'phone');
    expect(await stage.evaluate((element) => element.getBoundingClientRect().width)).toBe(390);
    await page.getByRole('button', { name: 'Desktop 1280', exact: true }).click();
    await expect(stage).toHaveAttribute('data-device', 'desktop');
    expect(await stage.evaluate((element) => element.getBoundingClientRect().width)).toBe(1280);
    await page.getByRole('button', { name: 'Ponsel 390', exact: true }).click();
    await expect(stage).toHaveAttribute('data-device', 'phone');

    const renameResponse = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.status() === 200,
    );
    await nameInput.fill('Toko Andalan');
    await nameInput.press('Enter');
    await renameResponse;
    await page.reload();
    await expect(page.getByLabel('Nama aplikasi')).toHaveValue('Toko Andalan');

    const invalidName = page.getByLabel('Nama aplikasi');
    await invalidName.fill('');
    await invalidName.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'Nama aplikasi harus' })).toBeVisible();
    await expect(invalidName).toHaveValue('Toko Andalan');

    await invalidName.fill('x'.repeat(81));
    await invalidName.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'Nama aplikasi harus' })).toBeVisible();
    await expect(invalidName).toHaveValue('Toko Andalan');

    await expect(page.locator('aside[aria-label="Struktur"]')).toBeVisible();
    await expect(page.locator('aside[aria-label="Atur"]')).toBeVisible();

    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.locator('aside[aria-label="Struktur"]')).toBeHidden();
    await expect(page.locator('aside[aria-label="Atur"]')).toBeHidden();
    await page.getByRole('button', { name: 'Struktur', exact: true }).click();
    const structureDialog = page.getByRole('dialog', { name: 'Struktur' });
    await expect(structureDialog).toBeVisible();
    await expect(structureDialog.getByRole('heading', { name: 'Halaman' })).toBeVisible();
    await structureDialog.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(structureDialog).toBeHidden();

    await page.getByRole('button', { name: 'Atur', exact: true }).click();
    const inspectorDialog = page.getByRole('dialog', { name: 'Atur' });
    await expect(inspectorDialog).toBeVisible();
    await expect(inspectorDialog.getByText('Pengaturan halaman')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(inspectorDialog).toBeHidden();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('button', { name: 'Struktur', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tambah', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Atur', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Tambah', exact: true }).click();
    const addDialog = page.getByRole('dialog', { name: 'Tambah blok' });
    await expect(addDialog).toBeVisible();
    await expect(addDialog.getByRole('button')).toHaveCount(8);
    await page.keyboard.press('Escape');
    await expect(addDialog).toBeHidden();

    await page.getByRole('button', { name: 'Atur', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Atur' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Atur' })).toBeHidden();

    await page.getByRole('button', { name: 'Struktur', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Struktur' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Struktur' })).toBeHidden();

    const horizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(horizontalOverflow).toBeLessThanOrEqual(1);
  });

  test('page add, edit, path invariant, reorder, delete, and limits', async ({ page }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-pages'));
    await createBlankApp(page);

    const inspector = inspectorPanel(page);
    const pathInput = inspector.getByLabel('Path halaman');
    await expect(pathInput).toHaveValue('');
    await expect(pathInput).toHaveAttribute('readonly', '');
    await inspector.getByLabel('Judul halaman').fill('Beranda');
    await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible();

    await structurePanel(page).getByRole('button', { name: 'Tambah halaman', exact: true }).click();
    await expect(inspector.getByLabel('Judul halaman')).toHaveValue('Halaman 2');
    await inspector.getByLabel('Judul halaman').fill('Tentang');
    await inspector.getByLabel('Path halaman').fill('tentang');
    await inspector.getByLabel('Lebar halaman').selectOption('wide');

    await structurePanel(page).getByRole('button', { name: 'Tambah halaman', exact: true }).click();
    await inspector.getByLabel('Judul halaman').fill('Kontak');
    await inspector.getByLabel('Path halaman').fill('kontak');

    const structure = structurePanel(page);
    await structure.getByRole('button', { name: 'Naikkan halaman Kontak' }).click();
    await structure.getByRole('button', { name: 'Naikkan halaman Kontak' }).click();
    await expect(inspector.getByLabel('Path halaman')).toHaveValue('');
    await expect(inspector.getByLabel('Path halaman')).toHaveAttribute('readonly', '');

    await selectPage(page, 'Beranda');
    await expect(inspector.getByLabel('Path halaman')).toHaveValue('beranda');
    await expect(inspector.getByLabel('Path halaman')).not.toHaveAttribute('readonly', '');

    await structure.getByRole('button', { name: 'Naikkan halaman Tentang' }).click();
    await selectPage(page, 'Beranda');
    await expect(inspector.getByLabel('Path halaman')).toHaveValue('beranda');
    await selectPage(page, 'Tentang');
    await expect(inspector.getByLabel('Path halaman')).toHaveValue('tentang');

    await structure.getByRole('button', { name: 'Hapus halaman Tentang' }).click();
    await expect(structure.getByText('Hapus halaman “Tentang”?')).toBeVisible();
    await structure.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(inspector.getByLabel('Judul halaman')).toHaveValue('Kontak');

    await selectPage(page, 'Beranda');
    await structure.getByRole('button', { name: 'Hapus halaman Beranda' }).click();
    await structure.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(structure.getByText('Minimal 1 halaman harus tersisa.')).toBeVisible();
    await expect(structure.getByRole('button', { name: 'Hapus halaman Kontak' })).toBeDisabled();

    for (let index = 0; index < 7; index += 1) {
      await structure.getByRole('button', { name: 'Tambah halaman', exact: true }).click();
    }
    await expect(structure.getByText('Maksimal 8 halaman telah tercapai.')).toBeVisible();
    await expect(structure.getByRole('button', { name: 'Tambah halaman', exact: true })).toBeDisabled();
    await expect(structure.locator('button[aria-pressed]:not([aria-label])')).toHaveCount(8);

    await waitSaved(page);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Kontak' })).toBeVisible();
    await expect(page.getByLabel('Judul halaman')).toHaveValue('Kontak');
  });

  test('blocks: all seven types, schema-only Inspector, reorder, insertion, and delete', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-blocks'));
    await createBlankApp(page);
    const inspector = inspectorPanel(page);
    const structure = structurePanel(page);
    const stage = page.locator('[data-device]');

    await addBlock(page, 'Judul');
    await expect(inspector.getByText('Tipe: Judul')).toBeVisible();
    await inspector.getByLabel('Teks judul').fill('Panduan Acara');
    await inspector.getByLabel('Tingkat judul').selectOption('3');
    await expect(page.getByRole('heading', { level: 3, name: 'Panduan Acara' })).toBeVisible();
    await expect(statusLocator(page)).toHaveText('Menyimpan…');

    await addBlock(page, 'Teks');
    await inspector.getByLabel('Isi teks').fill('Ikuti langkah berikut.');
    await expect(stage.getByText('Ikuti langkah berikut.')).toBeVisible();

    await addBlock(page, 'Catatan');
    await inspector.getByLabel('Nada catatan').selectOption('warning');
    await inspector.getByLabel('Judul (opsional)').fill('Perhatian');
    await inspector.getByLabel('Isi catatan').fill('Bawa kertas.');
    await expect(stage.getByText('Bawa kertas.')).toBeVisible();

    await addBlock(page, 'Garis pemisah');
    await expect(inspector.getByText('Garis pemisah tidak memiliki pengaturan tambahan.')).toBeVisible();

    await addBlock(page, 'Formulir');
    await expect(inspector.getByLabel('Koleksi')).toHaveValue('koleksi');
    await inspector.getByLabel('Label tombol kirim').fill('Kirim Sekarang');
    await inspector.getByLabel('Judul sukses').fill('Berhasil');
    await inspector.getByLabel('Teks sukses').fill('Data diterima.');
    await inspector.getByLabel('Catatan privasi (opsional)').fill('Data aman.');
    await expect(stage.getByRole('button', { name: 'Kirim Sekarang' })).toBeVisible();

    await addBlock(page, 'Daftar rekaman');
    await expect(inspector.getByLabel('Koleksi')).toHaveValue('koleksi_2');
    await expect(inspector.getByRole('checkbox', { name: /Nama/ })).toBeChecked();
    await inspector.getByLabel('Jumlah baris (5–50)').fill('15');
    await inspector.getByLabel('Teks saat kosong').fill('Belum ada peserta.');
    await expect(stage.getByText('Belum ada peserta.')).toBeVisible();

    await addBlock(page, 'Tautan');
    await inspector.getByLabel('Label tautan').fill('Kunjungi situs');
    await inspector.getByLabel('Tujuan tautan').selectOption('page');
    await expect(
      inspector
        .locator('p')
        .filter({ hasText: 'Tautan tidak boleh menunjuk ke halaman yang sama.' })
        .first(),
    ).toBeVisible();
    await inspector.getByLabel('Tujuan tautan').selectOption('url');
    await inspector.getByLabel('URL tujuan').fill('javascript:alert(1)');
    await expect(inspector.getByText('Gunakan https:, mailto:, atau tel:.')).toBeVisible();
    await inspector.getByLabel('URL tujuan').fill('https://contoh.id');
    await expect(stage.getByRole('link', { name: 'Kunjungi situs' })).toHaveAttribute(
      'href',
      'https://contoh.id',
    );

    await expect(
      inspector.locator('input[type="color"], input[type="file"], input[type="range"]'),
    ).toHaveCount(0);
    await expect(structure.locator('[draggable="true"]')).toHaveCount(0);
    await expect(stage.locator('[draggable="true"]')).toHaveCount(0);

    await selectBlock(page, 1);
    await structure.getByRole('button', { name: 'Turunkan blok 1' }).click();
    await expect(structure.locator('button[aria-label^="Pilih blok 1:"]')).toContainText(
      'Ikuti langkah',
    );
    await structure.getByRole('button', { name: 'Naikkan blok 2' }).click();
    await expect(structure.locator('button[aria-label^="Pilih blok 1:"]')).toContainText(
      'Panduan Acara',
    );

    await selectBlock(page, 1);
    await addBlock(page, 'Garis pemisah');
    await expect(structure.locator('button[aria-label^="Pilih blok 2:"]')).toContainText(
      'Garis pemisah',
    );
    await expect(structure.locator('button[aria-label^="Pilih blok "]')).toHaveCount(8);
    await inspector.getByRole('button', { name: 'Hapus blok' }).click();
    await expect(inspector.getByText('Hapus blok ini?')).toBeVisible();
    await inspector.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(structure.locator('button[aria-label^="Pilih blok "]')).toHaveCount(7);
    await expect(structure.locator('button[aria-label^="Pilih blok 1:"]')).toContainText(
      'Panduan Acara',
    );

    await waitSaved(page);
    await page.reload();
    await expect(page.getByRole('heading', { level: 3, name: 'Panduan Acara' })).toBeVisible();
    await expect(page.getByText('Bawa kertas.')).toBeVisible();
  });

  test('collections sheet CRUD, publicRead warning, preview update, and broken references', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-collections'));
    await createBlankApp(page);
    const stage = page.locator('[data-device]');

    await page.getByRole('button', { name: 'Kelola koleksi', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Kelola koleksi' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Belum ada koleksi. Tambahkan koleksi pertama untuk mulai mengumpulkan data.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Tambah koleksi', exact: true }).click();
    await expect(dialog.getByText('Minimal 1 bidang harus tersisa; bidang terakhir tidak dapat dihapus.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Hapus bidang Nama' })).toBeDisabled();
    await dialog.getByLabel('Nama koleksi').fill('Peserta');
    await dialog.getByLabel('Dapat dibaca publik').check();
    await expect(dialog.getByText('Koleksi ini dapat dibaca publik di aplikasi. Jangan menyimpan data sensitif.')).toBeVisible();

    await dialog.getByRole('button', { name: 'Tambah bidang', exact: true }).click();
    await expect(dialog.getByLabel('Label bidang')).toHaveCount(2);
    await dialog.getByLabel('Label bidang').nth(1).fill('Kategori');
    await dialog.getByLabel('Tipe bidang').nth(1).selectOption('select');
    const options = dialog.getByLabel('Opsi pilihan (satu per baris)');
    await options.fill('A\nA');
    await expect(dialog.getByText('Isi 1–20 opsi unik, masing-masing 1–60 karakter.')).toBeVisible();
    await options.fill('Ya\nTidak');
    await expect(dialog.getByText('Isi 1–20 opsi unik, masing-masing 1–60 karakter.')).toBeHidden();

    await dialog.getByRole('button', { name: 'Tambah bidang', exact: true }).click();
    await expect(dialog.getByLabel('Label bidang')).toHaveCount(3);
    await dialog.getByLabel('Label bidang').nth(2).fill('Email');
    await dialog.getByLabel('Tipe bidang').nth(2).selectOption('email');
    await dialog.getByRole('button', { name: 'Naikkan bidang Kategori' }).click();
    await expect(dialog.getByLabel('Label bidang').nth(0)).toHaveValue('Kategori');
    await dialog.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(dialog).toBeHidden();

    await addBlock(page, 'Formulir');
    await expect(stage.getByLabel('Kategori')).toBeVisible();
    await expect(stage.getByLabel('Kategori').locator('option')).toHaveText([
      'Pilih salah satu',
      'Ya',
      'Tidak',
    ]);
    await expect(stage.getByLabel('Nama')).toBeVisible();
    await expect(stage.getByLabel('Email')).toBeVisible();

    await addBlock(page, 'Daftar rekaman');
    await expect(stage.getByText('Belum ada data.')).toBeVisible();

    await page.getByRole('button', { name: 'Kelola koleksi', exact: true }).first().click();
    const reopen = page.getByRole('dialog', { name: 'Kelola koleksi' });
    await reopen.getByRole('button', { name: 'Hapus bidang Email' }).click();
    await expect(
      reopen.getByText('Bidang ini masih direferensikan oleh 1 kolom rekaman.'),
    ).toBeVisible();
    await reopen.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(reopen.getByLabel('Label bidang')).toHaveCount(2);
    await reopen.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(reopen).toBeHidden();

    await selectBlock(page, 2);
    await expect(inspectorPanel(page).getByText('Kolom tidak ditemukan pada koleksi.')).toBeVisible();

    await page.getByRole('button', { name: 'Kelola koleksi', exact: true }).first().click();
    const deleteCollectionDialog = page.getByRole('dialog', { name: 'Kelola koleksi' });
    await deleteCollectionDialog.getByRole('button', { name: 'Hapus koleksi', exact: true }).click();
    await expect(
      deleteCollectionDialog
        .getByText('Koleksi ini masih direferensikan oleh 2 blok. Publikasi akan diblokir sampai referensi diperbaiki.')
        .first(),
    ).toBeVisible();
    await deleteCollectionDialog.getByRole('button', { name: 'Ya, hapus' }).click();
    await deleteCollectionDialog.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(deleteCollectionDialog).toBeHidden();
    await expect(stage.getByText('Koleksi untuk blok ini tidak ditemukan.').first()).toBeVisible();
  });

  test('publish review validates broken references and flushes pending saves', async ({ page }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-review'));
    const appId = await createBlankApp(page);

    await inspectorPanel(page).getByLabel('Judul halaman').fill('Beranda');
    await addBlock(page, 'Formulir');
    await inspectorPanel(page).getByLabel('Label tombol kirim').fill('Kirim');

    await page.getByRole('button', { name: 'Kelola koleksi', exact: true }).first().click();
    const collectionsDialog = page.getByRole('dialog', { name: 'Kelola koleksi' });
    await collectionsDialog.getByLabel('Dapat dibaca publik').check();
    await expect(collectionsDialog.getByText('Koleksi ini dapat dibaca publik di aplikasi. Jangan menyimpan data sensitif.')).toBeVisible();
    await collectionsDialog.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(collectionsDialog).toBeHidden();

    const revisionBefore = await draftRevision(appId);
    await page.getByRole('button', { name: 'Terbitkan', exact: true }).click();
    const reviewDialog = page.getByRole('dialog', { name: 'Terbitkan aplikasi' });
    await expect(reviewDialog).toBeVisible();
    await expect.poll(() => draftRevision(appId)).toBeGreaterThan(revisionBefore);
    await expect(reviewDialog.getByText('Aplikasi baru')).toBeVisible();
    await expect(reviewDialog.getByText('Validasi selesai')).toBeVisible();
    await expect(reviewDialog.getByText('Semua referensi valid dan aplikasi siap diterbitkan.')).toBeVisible();
    await expect(reviewDialog.getByText(/Koleksi dapat dibaca publik: Formulir/)).toBeVisible();
    await expect(reviewDialog.getByText('1 halaman')).toBeVisible();
    await expect(reviewDialog.getByText('1 koleksi')).toBeVisible();
    await reviewDialog.getByRole('button', { name: 'Tutup', exact: true }).click();
    await expect(reviewDialog).toBeHidden();

    await page.getByRole('button', { name: 'Kelola koleksi', exact: true }).first().click();
    const deleteDialog = page.getByRole('dialog', { name: 'Kelola koleksi' });
    await deleteDialog.getByRole('button', { name: 'Hapus koleksi', exact: true }).click();
    await deleteDialog.getByRole('button', { name: 'Ya, hapus' }).click();
    await deleteDialog.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(deleteDialog).toBeHidden();
    await expect(page.locator('[data-device]').getByText('Koleksi untuk blok ini tidak ditemukan.')).toBeVisible();

    const revisionBeforeInvalid = await draftRevision(appId);
    await page.getByRole('button', { name: 'Terbitkan', exact: true }).click();
    await expect(reviewDialog).toBeVisible();
    await expect.poll(() => draftRevision(appId)).toBeGreaterThan(revisionBeforeInvalid);
    await expect(
      reviewDialog.getByRole('heading', { name: 'Perbaiki masalah berikut sebelum menerbitkan' }),
    ).toBeVisible();
    const issueButton = reviewDialog.locator('ol button').first();
    await expect(issueButton).toBeVisible();
    await expect(issueButton).toBeFocused();
    await expect(issueButton).toContainText('Halaman Beranda');
    await expect(issueButton).toContainText('Blok Formulir');
    await expect(issueButton).toContainText('Koleksi yang direferensikan tidak ditemukan.');
    await issueButton.click();
    await expect(reviewDialog).toBeHidden();
    await expect(
      inspectorPanel(page).getByText(
        'Koleksi tidak ditemukan. Pilih koleksi lain atau perbaiki di Kelola koleksi.',
      ),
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

    await addBlock(page, 'Judul');
    await inspectorPanel(page).getByLabel('Teks judul').fill('Dari tab pertama');
    await waitSaved(page);

    await secondPage.getByLabel('Judul halaman').fill('Tab Kedua');
    await expect(statusLocator(secondPage)).toHaveText('Konflik', { timeout: 5_000 });
    await expect(
      secondPage.getByText('Perubahan disimpan di tab lain. Muat versi terbaru untuk melanjutkan.'),
    ).toBeVisible();

    await secondPage.getByRole('button', { name: 'Terbitkan', exact: true }).click();
    await expect(
      secondPage.getByText('Simpan draft terlebih dahulu sebelum menerbitkan.'),
    ).toBeVisible();
    await expect(secondPage.getByRole('dialog', { name: 'Terbitkan aplikasi' })).toBeHidden();

    await secondPage
      .getByRole('button', { name: 'Muat versi terbaru', exact: true })
      .click();
    const confirmDialog = secondPage.getByRole('dialog', { name: 'Muat versi terbaru?' });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Muat versi terbaru', exact: true }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(statusLocator(secondPage)).toHaveText('Tersimpan');
    await expect(
      secondPage.getByText('Perubahan disimpan di tab lain. Muat versi terbaru untuk melanjutkan.'),
    ).toBeHidden();
    await expect(secondPage.getByRole('heading', { level: 1, name: 'Halaman 1' })).toBeVisible();
    await expect(secondPage.getByRole('heading', { level: 2, name: 'Dari tab pertama' })).toBeVisible();
    await expect(secondPage.getByLabel('Judul halaman')).toHaveValue('Halaman 1');

    await secondPage.reload();
    await expect(secondPage.getByRole('heading', { level: 2, name: 'Dari tab pertama' })).toBeVisible();
    await secondPage.close();
  });

  test('network failures retry with 1/2/4/8 second delays and recover via Coba lagi', async ({
    page,
  }) => {
    test.setTimeout(45_000);
    await loginWithMagicLink(page, uniqueEmail('editor-retry'));
    await createBlankApp(page);

    let failPosts = true;
    let posts = 0;
    await page.route('**/*', async (route) => {
      if (route.request().method() === 'POST') {
        posts += 1;
        if (failPosts) {
          await route.abort('failed');
          return;
        }
      }
      await route.continue();
    });

    await addBlock(page, 'Judul');
    await inspectorPanel(page).getByLabel('Teks judul').fill('Simpan Retry');
    await expect.poll(() => posts, { timeout: 5_000 }).toBeGreaterThanOrEqual(1);
    await expect.poll(() => posts, { timeout: 5_000 }).toBeGreaterThanOrEqual(2);
    await expect(statusLocator(page)).toHaveText('Gagal menyimpan — Coba lagi', {
      timeout: 20_000,
    });
    expect(posts).toBe(5);
    await expect(page.getByRole('button', { name: 'Coba lagi', exact: true })).toBeVisible();

    failPosts = false;
    await page.getByRole('button', { name: 'Coba lagi', exact: true }).click();
    await expect(statusLocator(page)).toHaveText('Tersimpan', { timeout: 5_000 });
    expect(posts).toBe(6);
    await page.reload();
    await expect(page.getByRole('heading', { level: 2, name: 'Simpan Retry' })).toBeVisible();
  });

  test('preview navigates pages and submits forms locally without writing records', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('editor-preview'));
    const appId = await createBlankApp(page);

    await inspectorPanel(page).getByLabel('Judul halaman').fill('Beranda');
    await addBlock(page, 'Formulir');
    await inspectorPanel(page).getByLabel('Label tombol kirim').fill('Kirim');
    await expect(statusLocator(page)).toHaveText('Menyimpan…');

    await structurePanel(page).getByRole('button', { name: 'Tambah halaman', exact: true }).click();
    await inspectorPanel(page).getByLabel('Judul halaman').fill('Tentang');
    await selectPage(page, 'Beranda');
    await addBlock(page, 'Tautan');
    await inspectorPanel(page).getByLabel('Label tautan').fill('Ke Tentang');
    await inspectorPanel(page).getByLabel('Tujuan tautan').selectOption('page');
    await expect(inspectorPanel(page).getByLabel('Halaman tujuan')).not.toHaveValue('');
    await waitSaved(page);

    let actionRequests = 0;
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.headers()['next-action']) {
        actionRequests += 1;
      }
    });

    await page.getByRole('button', { name: 'Pratinjau', exact: true }).click();
    await expect(
      page.getByText('Mode pratinjau — navigasi dan kiriman form diproses lokal tanpa menyimpan data.'),
    ).toBeVisible();

    await page.getByLabel('Nama', { exact: true }).fill('Budi');
    await page.getByRole('button', { name: 'Kirim', exact: true }).click();
    await expect(page.getByText('Terima kasih')).toBeVisible();
    expect(actionRequests).toBe(0);
    expect(await appRecordCount(appId)).toBe(0);

    await page.getByRole('link', { name: 'Ke Tentang' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tentang' })).toBeVisible();
    expect(page.url()).toContain(`/studio/${appId}`);
    expect(actionRequests).toBe(0);
    expect(await appRecordCount(appId)).toBe(0);

    await page.getByRole('button', { name: 'Keluar dari pratinjau', exact: true }).click();
    await expect(
      page.getByText('Mode pratinjau — navigasi dan kiriman form diproses lokal tanpa menyimpan data.'),
    ).toBeHidden();
    await expect(page.getByRole('button', { name: 'Pratinjau', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Tentang' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Beranda' })).toBeVisible();
    await expect(structurePanel(page).locator('button[aria-label^="Pilih blok 1:"]')).toContainText(
      'Formulir',
    );
    expect(actionRequests).toBe(0);
    expect(await appRecordCount(appId)).toBe(0);
  });
});
