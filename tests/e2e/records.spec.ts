import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  loginWithMagicLink,
  publishedVersionId,
  seedTestRecords,
  uniqueEmail,
} from './helpers';

async function createPublishedTemplateApp(page: Page, slug: string): Promise<string> {
  await page.goto('/studio/new?template=intake-klien');
  await page.getByRole('button', { name: 'Gunakan template ini' }).click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
  const appId = page.url().split('/').pop() ?? '';
  await page.getByRole('button', { name: 'Terbitkan', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Terbitkan aplikasi' });
  await expect(review).toBeVisible();
  await review.getByLabel('Slug publik').fill(slug);
  await review.getByRole('button', { name: 'Terbitkan sekarang', exact: true }).click();
  await expect(review.getByText('Aplikasi berhasil diterbitkan')).toBeVisible({
    timeout: 5_000,
  });
  await review.getByRole('button', { name: 'Tutup', exact: true }).click();
  return appId;
}

test.describe('record management and CSV export', () => {
  test('add, validate, edit, search, detail, delete, mobile cards, and download CSV', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('records-flow'));
    const appId = await createPublishedTemplateApp(page, 'records-flow');

    await page.goto('/studio');
    const dataLink = page.locator(`a[href="/studio/${appId}/data"]`);
    await expect(dataLink).toBeVisible();
    await dataLink.click();
    await expect(page).toHaveURL(new RegExp(`/studio/${appId}/data$`));

    await expect(page.getByRole('heading', { level: 1, name: 'Data aplikasi' })).toBeVisible();
    await expect(page.getByText('Validasi dan kolom memakai versi terbit saat ini.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Intake Klien', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByText('0 rekaman')).toBeVisible();
    await expect(page.getByText('Belum ada rekaman')).toBeVisible();

    await page.getByRole('button', { name: 'Tambah rekaman', exact: true }).click();
    const addSheet = page.getByRole('dialog', { name: 'Tambah rekaman' });
    await expect(addSheet).toBeVisible();
    await addSheet.getByRole('button', { name: 'Simpan rekaman', exact: true }).click();
    await expect(addSheet.getByText('Wajib diisi.').first()).toBeVisible();
    await expect(addSheet).toBeVisible();

    await addSheet.getByLabel('Nama lengkap').fill('Siti Rahma');
    await addSheet.getByLabel('Email').fill('siti@example.test');
    await addSheet.getByLabel('Nomor telepon').fill('+62812');
    await addSheet.getByLabel('Jenis layanan').selectOption({ label: 'Situs web' });
    await addSheet.getByLabel('Ceritakan kebutuhan Anda').fill('Butuh situs portofolio.');
    await addSheet.getByRole('button', { name: 'Simpan rekaman', exact: true }).click();
    await expect(addSheet).toBeHidden();

    const table = page.getByRole('table');
    await expect(table.getByText('Siti Rahma')).toBeVisible();
    await expect(page.getByText('1 rekaman')).toBeVisible();

    await page.getByRole('button', { name: 'Tambah rekaman', exact: true }).click();
    const secondSheet = page.getByRole('dialog', { name: 'Tambah rekaman' });
    await secondSheet.getByLabel('Nama lengkap').fill('=2+2');
    await secondSheet.getByLabel('Email').fill('formula@example.test');
    await secondSheet.getByLabel('Nomor telepon').fill('+62813');
    await secondSheet.getByLabel('Jenis layanan').selectOption({ label: 'Identitas visual' });
    await secondSheet.getByRole('button', { name: 'Simpan rekaman', exact: true }).click();
    await expect(secondSheet).toBeHidden();
    await expect(table.getByText('=2+2')).toBeVisible();
    await expect(page.getByText('2 rekaman')).toBeVisible();

    await table
      .locator('tr')
      .filter({ hasText: 'Siti Rahma' })
      .getByRole('button', { name: 'Detail' })
      .click();
    const detailSheet = page.getByRole('dialog', { name: 'Detail rekaman' });
    await expect(detailSheet).toBeVisible();
    await expect(detailSheet.getByText('Siti Rahma')).toBeVisible();
    await expect(detailSheet.getByText('+62812')).toBeVisible();
    await expect(detailSheet.getByText('Butuh situs portofolio.')).toBeVisible();

    await detailSheet.getByRole('button', { name: 'Ubah', exact: true }).click();
    await expect(detailSheet).toBeHidden();
    const editSheet = page.getByRole('dialog', { name: 'Ubah rekaman' });
    await expect(editSheet).toBeVisible();
    await expect(editSheet.getByLabel('Nama lengkap')).toHaveValue('Siti Rahma');
    await expect(editSheet.getByLabel('Email')).toHaveValue('siti@example.test');
    await editSheet.getByLabel('Nama lengkap').fill('Siti Diubah');
    await editSheet.getByRole('button', { name: 'Simpan rekaman', exact: true }).click();
    await expect(editSheet).toBeHidden();
    await expect(table.getByText('Siti Diubah')).toBeVisible();

    await page.getByLabel('Cari rekaman').fill('SITI');
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await expect(page).toHaveURL(/q=SITI/);
    await expect(table.getByText('Siti Diubah')).toBeVisible();
    await expect(table.getByText('=2+2')).toHaveCount(0);
    await expect(page.getByText('1 rekaman')).toBeVisible();
    await page.getByRole('link', { name: 'Hapus pencarian', exact: true }).click();
    await expect(page).not.toHaveURL(/q=/);
    await expect(table.getByText('=2+2')).toBeVisible();

    await table
      .locator('tr')
      .filter({ hasText: '=2+2' })
      .getByRole('button', { name: 'Detail' })
      .click();
    await expect(detailSheet).toBeVisible();
    await detailSheet.getByRole('button', { name: 'Hapus rekaman', exact: true }).click();
    await expect(detailSheet.getByText('Hapus rekaman ini? Tindakan ini permanen.')).toBeVisible();
    await detailSheet.getByRole('button', { name: 'Ya, hapus', exact: true }).click();
    await expect(detailSheet).toBeHidden();
    await expect(page.getByText('1 rekaman')).toBeVisible();
    await expect(table.getByText('=2+2')).toHaveCount(0);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Ekspor CSV', exact: true }).click();
    const download = await downloadPromise;
    const apiResponse = await page.request.get(
      `/api/apps/${appId}/export/intake_klien`,
    );
    expect(apiResponse.status()).toBe(200);
    expect(apiResponse.headers()['content-type']).toContain('text/csv; charset=utf-8');
    expect(apiResponse.headers()['content-disposition']).toMatch(
      /^attachment; filename="records-flow-intake_klien-\d{8}\.csv"$/,
    );
    await apiResponse.dispose();
    expect(download.suggestedFilename()).toMatch(/^records-flow-intake_klien-\d{8}\.csv$/);
    const filePath = await download.path();
    if (!filePath) throw new Error('CSV download did not produce a file');
    const bytes = await readFile(filePath);
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
    expect(csv.startsWith('\uFEFFNama lengkap,Email,Nomor telepon,Jenis layanan')).toBe(true);
    expect(csv).toContain('Siti Diubah');
    expect(csv).toContain("'+62812");
    expect(csv).toContain('\r\n');
    expect(csv).not.toContain('"=2+2"');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Data aplikasi' })).toBeVisible();
    const mobileList = page.getByRole('list', { name: 'Daftar rekaman Intake Klien' });
    await expect(mobileList).toBeVisible();
    await expect(page.getByRole('table')).toBeHidden();
    await expect(mobileList.getByText('Siti Diubah')).toBeVisible();
    await mobileList.getByRole('button', { name: 'Detail' }).click();
    await expect(page.getByRole('dialog', { name: 'Detail rekaman' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Detail rekaman' }).getByText('+62812')).toBeVisible();
    await page.getByRole('dialog', { name: 'Detail rekaman' }).getByRole('button', { name: 'Tutup', exact: true }).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('pagination shows 50 rows per page in newest-first order and search can be cleared', async ({
    page,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('records-page'));
    const appId = await createPublishedTemplateApp(page, 'records-page');
    const versionId = await publishedVersionId(appId);
    if (!versionId) throw new Error('published version missing');
    await seedTestRecords(
      appId,
      versionId,
      'intake_klien',
      Array.from({ length: 55 }, (_, index) => {
        const number = index + 1;
        const minute = String(number).padStart(2, '0');
        return {
          data: {
            nama: `Peserta ${String(number).padStart(2, '0')}`,
            email: `peserta${minute}@example.test`,
            jenis_layanan: 'Situs web',
          },
          createdAt: `2026-01-01T00:${minute}:00.000Z`,
        };
      }),
    );

    await page.goto(`/studio/${appId}/data`);
    await expect(page.getByRole('heading', { level: 1, name: 'Data aplikasi' })).toBeVisible();
    await expect(page.getByText('55 rekaman')).toBeVisible();
    await expect(page.getByText('Halaman 1 dari 2')).toBeVisible();
    const table = page.getByRole('table');
    await expect(table.locator('tbody tr')).toHaveCount(50);
    await expect(table.locator('tbody tr').first()).toContainText('Peserta 55');
    await expect(table.locator('tbody tr').last()).toContainText('Peserta 06');

    await page.getByRole('link', { name: 'Halaman berikutnya' }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText('Halaman 2 dari 2')).toBeVisible();
    await expect(table.locator('tbody tr')).toHaveCount(5);
    await expect(table.locator('tbody tr').first()).toContainText('Peserta 05');
    await expect(table.locator('tbody tr').last()).toContainText('Peserta 01');

    await page.getByLabel('Cari rekaman').fill('peserta 05');
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await expect(page).toHaveURL(/q=peserta/);
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await expect(table.locator('tbody tr').first()).toContainText('Peserta 05');

    await page.getByLabel('Cari rekaman').fill('tidak ditemukan');
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await expect(page.getByText('Rekaman tidak ditemukan')).toBeVisible();
    await page.getByRole('link', { name: 'Hapus pencarian', exact: true }).click();
    await expect(page.getByText('55 rekaman')).toBeVisible();
  });
});
