import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const TEMPLATES = [
  { slug: 'intake-klien', name: 'Intake Klien' },
  { slug: 'permintaan-booking', name: 'Permintaan Booking' },
  { slug: 'formulir-pesanan', name: 'Formulir Pesanan' },
  { slug: 'survei-umpan-balik', name: 'Survei Umpan Balik' },
  { slug: 'direktori-vendor', name: 'Direktori Vendor' },
  { slug: 'kalender-acara', name: 'Kalender Acara' },
] as const;

function trackNetwork(page: Page, localOrigin: string) {
  const writes: string[] = [];
  const externalOrigins = new Set<string>();
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith('http')) return;
    const origin = new URL(url).origin;
    if (origin !== localOrigin) externalOrigins.add(origin);
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
      writes.push(`${request.method()} ${url}`);
    }
  });
  return { writes, externalOrigins };
}

test.describe('template gallery and detail', () => {
  test('gallery renders six live demos, header/footer links, and local interactions without writes', async ({
    page,
  }, testInfo) => {
    const baseURL = testInfo.project.use.baseURL ?? 'http://localhost:3000';
    const localOrigin = new URL(baseURL).origin;
    const network = trackNetwork(page, localOrigin);

    const response = await page.goto('/templates');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Template' })).toBeVisible();
    await expect(page.locator('article')).toHaveCount(6);
    for (const template of TEMPLATES) {
      await expect(page.getByRole('heading', { level: 2, name: template.name })).toBeVisible();
    }
    await expect(page.getByRole('link', { name: 'MicroApp Studio', exact: true })).toHaveAttribute(
      'href',
      '/',
    );
    await expect(page.getByRole('link', { name: 'Masuk' })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', { name: 'Mulai membuat' })).toHaveAttribute(
      'href',
      '/studio/new',
    );
    await expect(page.getByRole('link', { name: 'Kebijakan Privasi' })).toHaveAttribute(
      'href',
      '/privacy',
    );
    await expect(page.getByRole('link', { name: 'Ketentuan Penggunaan' })).toHaveAttribute(
      'href',
      '/terms',
    );
    expect(await page.locator('article form').count()).toBe(4);

    const intake = page.locator('article', { hasText: 'Intake Klien' }).first();
    const form = intake.locator('form');
    await form.getByRole('button', { name: 'Kirim permintaan' }).click();
    await expect(form.getByLabel('Nama lengkap')).toBeFocused();
    await expect(form.getByLabel('Nama lengkap')).toHaveAttribute('aria-invalid', 'true');
    await expect(intake.getByText('Wajib diisi.').first()).toBeVisible();
    await expect(form.getByText('Periksa kembali isian yang ditandai.')).toBeVisible();

    await form.getByLabel('Nama lengkap').fill('Uji Demo');
    await form.getByLabel('Email').fill('uji@contoh.id');
    await form.getByLabel('Jenis layanan').selectOption({ label: 'Situs web' });
    await form.getByRole('button', { name: 'Kirim permintaan' }).click();
    await expect(intake.getByText('Permintaan Anda sudah kami terima')).toBeVisible();
    await expect(intake.getByText('Terima kasih telah mengisi intake klien.')).toBeVisible();
    await expect(intake.locator('form')).toHaveCount(0);
    await expect(intake.locator('[data-demo-submissions="1"]')).toHaveCount(1);

    await intake.getByRole('link', { name: 'Apa yang terjadi setelah ini?' }).click();
    await expect(intake.getByRole('heading', { name: 'Setelah formulir dikirim' })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/templates');
    await expect(intake.getByRole('heading', { level: 1, name: 'Langkah Berikutnya' })).toBeVisible();

    const directory = page.locator('article', { hasText: 'Direktori Vendor' }).first();
    await expect(directory.getByRole('table').getByText('Dapur Sedap Nusantara')).toBeVisible();
    await directory.getByRole('link', { name: 'Cara menambah data' }).click();
    await expect(directory.getByRole('heading', { name: 'Menjaga direktori tetap rapi' })).toBeVisible();

    const calendar = page.locator('article', { hasText: 'Kalender Acara' }).first();
    await expect(calendar.getByRole('table').getByText('Lokakarya Menulis Cerita Pendek')).toBeVisible();
    await calendar.getByRole('link', { name: 'Panduan penyelenggara' }).click();
    await expect(calendar.getByRole('heading', { name: 'Cara menambah acara' })).toBeVisible();

    expect(network.writes).toEqual([]);
    expect([...network.externalOrigins]).toEqual([]);
  });

  test('every template detail has CTA next target and an interactive local demo', async ({
    page,
  }, testInfo) => {
    const baseURL = testInfo.project.use.baseURL ?? 'http://localhost:3000';
    const localOrigin = new URL(baseURL).origin;
    const network = trackNetwork(page, localOrigin);

    const formCases: Record<
      string,
      {
        submit: string;
        success: string;
        fields: Array<{ label: string; value: string; kind?: 'select' }>;
      }
    > = {
      'intake-klien': {
        submit: 'Kirim permintaan',
        success: 'Permintaan Anda sudah kami terima',
        fields: [
          { label: 'Nama lengkap', value: 'uji@contoh.id' },
          { label: 'Email', value: 'uji@contoh.id' },
          { label: 'Jenis layanan', value: 'Situs web', kind: 'select' },
        ],
      },
      'permintaan-booking': {
        submit: 'Kirim permintaan booking',
        success: 'Permintaan booking terkirim',
        fields: [
          { label: 'Nama pemesan', value: 'Pemesan Demo' },
          { label: 'Email', value: 'demo@contoh.id' },
          { label: 'Jenis sesi', value: 'Workshop', kind: 'select' },
          { label: 'Tanggal yang diinginkan', value: '2026-12-20' },
          { label: 'Perkiraan jumlah peserta', value: '12' },
        ],
      },
      'formulir-pesanan': {
        submit: 'Kirim pesanan',
        success: 'Pesanan sudah kami terima',
        fields: [
          { label: 'Nama penerima', value: 'Penerima Demo' },
          { label: 'Email', value: 'demo@contoh.id' },
          { label: 'Nomor telepon', value: '08123456789' },
          { label: 'Produk', value: 'Paket Kopi Nusantara', kind: 'select' },
          { label: 'Jumlah paket', value: '2' },
          { label: 'Tanggal pengiriman diinginkan', value: '2026-12-24' },
          { label: 'Alamat pengiriman', value: 'Jl. Contoh No. 1, Bandung' },
        ],
      },
      'survei-umpan-balik': {
        submit: 'Kirim umpan balik',
        success: 'Terima kasih atas masukan Anda',
        fields: [
          { label: 'Penilaian keseluruhan', value: 'Sangat baik', kind: 'select' },
          { label: 'Kecepatan layanan', value: 'Cepat', kind: 'select' },
          { label: 'Apa yang bisa kami perbaiki?', value: 'Tambah jam operasional.' },
        ],
      },
    };

    for (const template of TEMPLATES) {
      const response = await page.goto(`/templates/${template.slug}`);
      expect(response?.status()).toBe(200);
      await expect(
        page.getByRole('heading', { level: 1, name: template.name }).first(),
      ).toBeVisible();

      const cta = page.getByRole('link', { name: 'Gunakan template' }).first();
      const href = await cta.getAttribute('href');
      expect(href).toBeTruthy();
      const target = new URL(href ?? '', baseURL);
      expect(target.pathname).toBe('/login');
      expect(target.searchParams.get('next')).toBe(`/studio/new?template=${template.slug}`);

      const formCase = formCases[template.slug];
      if (formCase) {
        for (const field of formCase.fields) {
          const control = page.locator('main').getByLabel(field.label);
          if (field.kind === 'select') {
            await control.selectOption({ label: field.value });
          } else {
            await control.fill(field.value);
          }
        }
        await page.getByRole('button', { name: formCase.submit }).click();
        await expect(page.getByText(formCase.success)).toBeVisible();
        await expect(page.locator('main form')).toHaveCount(0);
      } else if (template.slug === 'direktori-vendor') {
        await expect(page.locator('main').getByText('Dapur Sedap Nusantara').first()).toBeVisible();
        await page.getByRole('link', { name: 'Cara menambah data' }).click();
        await expect(
          page.getByRole('heading', { name: 'Menjaga direktori tetap rapi' }),
        ).toBeVisible();
      } else {
        await expect(
          page.locator('main').getByText('Lokakarya Menulis Cerita Pendek').first(),
        ).toBeVisible();
        await page.getByRole('link', { name: 'Panduan penyelenggara' }).click();
        await expect(page.getByRole('heading', { name: 'Cara menambah acara' })).toBeVisible();
      }
    }

    expect(network.writes).toEqual([]);
    expect([...network.externalOrigins]).toEqual([]);
  });

  test('unknown template slug returns 404', async ({ page }) => {
    const response = await page.goto('/templates/tidak-dikenal');
    expect(response?.status()).toBe(404);
  });

  test.describe('mobile 390', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('gallery and detail fit without horizontal overflow and demos stay interactive', async ({
      page,
    }, testInfo) => {
      const baseURL = testInfo.project.use.baseURL ?? 'http://localhost:3000';
      const localOrigin = new URL(baseURL).origin;
      const network = trackNetwork(page, localOrigin);

      await page.goto('/templates');
      await expect(page.getByRole('heading', { level: 1, name: 'Template' })).toBeVisible();
      const ctaBox = await page.getByRole('link', { name: 'Mulai membuat' }).boundingBox();
      expect(ctaBox?.height ?? 0).toBeGreaterThanOrEqual(44);
      const navLinks = page.locator('header nav a');
      expect(await navLinks.count()).toBe(3);

      const overflowGallery = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflowGallery).toBeLessThanOrEqual(1);

      const directory = page.locator('article', { hasText: 'Direktori Vendor' }).first();
      await expect(directory.locator('ul')).toBeVisible();
      await expect(directory.locator('table')).toBeHidden();
      await expect(directory.locator('ul').getByText('Dapur Sedap Nusantara')).toBeVisible();

      await page.goto('/templates/direktori-vendor');
      const overflowDetail = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflowDetail).toBeLessThanOrEqual(1);
      await expect(page.locator('main ul').getByText('Dapur Sedap Nusantara')).toBeVisible();

      await page.goto('/templates/intake-klien');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Intake Klien' }).first(),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Kirim permintaan' }).click();
      await expect(page.getByLabel('Nama lengkap')).toBeFocused();
      await expect(page.getByText('Wajib diisi.').first()).toBeVisible();
      await page.getByLabel('Nama lengkap').fill('Demo Ponsel');
      await page.getByLabel('Email').fill('ponsel@contoh.id');
      await page.getByLabel('Jenis layanan').selectOption({ label: 'Situs web' });
      await page.getByRole('button', { name: 'Kirim permintaan' }).click();
      await expect(page.getByText('Permintaan Anda sudah kami terima')).toBeVisible();
      const overflowAfterSubmit = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflowAfterSubmit).toBeLessThanOrEqual(1);
      await expect(page.getByRole('link', { name: 'Gunakan template' }).first()).toBeVisible();

      expect(network.writes).toEqual([]);
      expect([...network.externalOrigins]).toEqual([]);
    });
  });
});
