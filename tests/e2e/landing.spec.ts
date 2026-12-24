import { expect, test } from '@playwright/test';
import { copy } from '@/lib/copy';
import { TEMPLATE_SLUGS } from '@/modules/templates/catalog';

test.describe('public landing and navigation', () => {
  test('renders the hero and required sections in order from SSR HTML', async ({
    page,
    request,
  }) => {
    const ssr = await request.get('/');
    expect(ssr.status()).toBe(200);
    const html = await ssr.text();
    expect(html).toContain(copy.landing.heroTitle);
    expect(html).toContain(copy.landing.heroPrimary);
    expect(html).toContain(copy.landing.heroSecondary);
    expect(html).toContain(copy.landing.problemTitle);
    const escapedHero = copy.landing.heroTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    expect(html).toMatch(new RegExp(`<h1[^>]*>${escapedHero}</h1>`));

    await page.goto('/');
    const hero = page.getByRole('heading', { level: 1, name: copy.landing.heroTitle });
    await expect(hero).toBeVisible();
    let previousY = (await hero.boundingBox())?.y ?? 0;
    for (const heading of [
      copy.landing.problemTitle,
      copy.landing.processTitle,
      copy.landing.templateIndexTitle,
      copy.landing.calmTitle,
      copy.landing.closingTitle,
    ]) {
      const locator = page.getByRole('heading', { name: heading, exact: true });
      await expect(locator).toBeVisible();
      const box = await locator.boundingBox();
      expect(box?.y ?? 0, heading).toBeGreaterThan(previousY);
      previousY = box?.y ?? previousY;
    }

    for (const step of copy.landing.steps) {
      await expect(page.getByText(step.number, { exact: true }).first()).toBeVisible();
      await expect(page.getByRole('heading', { level: 3, name: step.title })).toBeVisible();
      await expect(page.getByText(step.body)).toBeVisible();
    }
    for (const point of copy.landing.calmPoints) {
      await expect(page.getByRole('heading', { level: 3, name: point.title })).toBeVisible();
      await expect(page.getByText(point.body)).toBeVisible();
    }

    for (const slug of TEMPLATE_SLUGS) {
      await expect(page.locator(`a[href="/templates/${slug}"]`).first()).toBeVisible();
    }
    await expect(
      page.getByRole('link', { name: copy.landing.templateIndexAll }).first(),
    ).toHaveAttribute('href', '/templates');

    const header = page.getByRole('banner');
    await expect(header.getByRole('link', { name: 'MicroApp Studio', exact: true })).toHaveAttribute(
      'href',
      '/',
    );
    await expect(header.getByRole('link', { name: 'Template', exact: true })).toHaveAttribute(
      'href',
      '/templates',
    );
    await expect(header.getByRole('link', { name: copy.navigation.login })).toHaveAttribute(
      'href',
      '/login',
    );
    await expect(header.getByRole('link', { name: copy.navigation.startCreating })).toHaveAttribute(
      'href',
      '/studio/new',
    );
    const footer = page.getByRole('contentinfo');
    await expect(footer.getByRole('link', { name: copy.footer.privacy })).toHaveAttribute(
      'href',
      '/privacy',
    );
    await expect(footer.getByRole('link', { name: copy.footer.terms })).toHaveAttribute(
      'href',
      '/terms',
    );
    await expect(footer.getByRole('link', { name: copy.footer.attribution })).toHaveAttribute(
      'href',
      '/',
    );

    const text = (await page.locator('body').innerText()).toLowerCase();
    for (const forbidden of [
      'testimoni',
      'dipercaya',
      'pelanggan',
      'harga mulai',
      'ribuan',
      'garansi',
    ]) {
      expect(text, forbidden).not.toContain(forbidden);
    }
  });

  test('plate tabs are keyboard and pointer interactive and demos never write', async ({
    page,
  }) => {
    await page.goto('/');
    const postRequests: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST') postRequests.push(request.url());
    });

    const tablist = page.getByRole('tablist', { name: copy.landing.plateTabsLabel });
    await expect(tablist).toBeVisible();
    const tabs = tablist.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    await expect(tabs.nth(0)).toHaveText('Intake Klien');
    await expect(tabs.nth(1)).toHaveText('Permintaan Booking');
    await expect(tabs.nth(2)).toHaveText('Formulir Pesanan');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');

    await page.getByLabel('Nama lengkap').fill('Uji Demo');
    await page.getByLabel('Email').fill('demo@example.test');
    await page.getByLabel('Jenis layanan').selectOption({ label: 'Situs web' });
    await page.getByRole('button', { name: 'Kirim permintaan', exact: true }).click();
    await expect(page.getByText('Permintaan Anda sudah kami terima')).toBeVisible();
    expect(page.url()).toMatch(/\/$/);

    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(
      page.getByRole('tabpanel').getByRole('heading', { name: 'Permintaan Booking' }),
    ).toBeVisible();
    await expect(page.getByLabel('Nama pemesan')).toBeVisible();

    await tabs.nth(2).click();
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(
      page.getByRole('tabpanel').getByRole('heading', { name: 'Formulir Pesanan' }),
    ).toBeVisible();
    await expect(page.getByLabel('Nama penerima')).toBeVisible();

    await tabs.nth(2).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.nth(1)).toBeFocused();
    expect(postRequests).toEqual([]);
  });

  test('mobile hero, tabs, and closing CTA fit without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: copy.landing.heroTitle }),
    ).toBeVisible();
    const header = page.getByRole('banner');
    for (const name of ['Template', copy.navigation.login, copy.navigation.startCreating]) {
      const link = header.getByRole('link', { name, exact: true });
      await expect(link).toBeVisible();
      await link.focus();
      await expect(link).toBeFocused();
    }
    const heroCta = page.getByRole('link', { name: copy.landing.heroSecondary }).first();
    await heroCta.scrollIntoViewIfNeeded();
    await heroCta.focus();
    await expect(heroCta).toBeFocused();

    const tablist = page.getByRole('tablist', { name: copy.landing.plateTabsLabel });
    await tablist.getByRole('tab', { name: 'Permintaan Booking' }).click();
    await expect(
      page.getByRole('tabpanel').getByRole('heading', { name: 'Permintaan Booking' }),
    ).toBeVisible();

    const closing = page.getByRole('link', {
      name: copy.landing.closingPrimary,
      exact: true,
    }).last();
    await closing.scrollIntoViewIfNeeded();
    await expect(closing).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('public pages contain no dead internal links', async ({ page, request }) => {
    const routes = ['/', '/templates', '/templates/intake-klien', '/privacy', '/terms'];
    const hrefs = new Set<string>();
    const origin = new URL(page.url() || 'http://localhost:3000').origin;
    for (const route of routes) {
      await page.goto(route);
      const links = await page.evaluate(() =>
        Array.from(document.querySelectorAll('a[href]')).map((anchor) =>
          anchor.getAttribute('href'),
        ),
      );
      for (const href of links) {
        if (!href || href.startsWith('#') || href.startsWith('mailto:')) continue;
        if (href.startsWith('/') || href.startsWith('http')) hrefs.add(href);
      }
    }
    const currentOrigin = new URL(page.url()).origin;
    expect(origin).toBeTruthy();
    expect([...hrefs].length).toBeGreaterThan(8);
    expect(hrefs.has('/studio/new')).toBe(true);
    expect(hrefs.has('/login')).toBe(true);
    expect(hrefs.has('/privacy')).toBe(true);
    expect(hrefs.has('/terms')).toBe(true);
    for (const href of hrefs) {
      const target = href.startsWith('http')
        ? href
        : `${currentOrigin}${href}`;
      const response = await request.get(target, { maxRedirects: 10 });
      expect(response.status(), href).toBeLessThan(400);
    }
  });
});
