import { expect, test } from '@playwright/test';
import { copy } from '@/lib/copy';
import { TEMPLATE_SLUGS } from '@/modules/templates/catalog';
import { loginWithMagicLink, uniqueEmail } from './helpers';

const INDEXABLE_ROUTES = [
  '/',
  '/templates',
  ...TEMPLATE_SLUGS.map((slug) => `/templates/${slug}`),
  '/privacy',
  '/terms',
];

test.describe('metadata, robots, sitemap, legal pages, and noindex runtime', () => {
  test('indexable routes have unique metadata, absolute canonical, and Open Graph basics', async ({
    page,
  }) => {
    const titles = new Set<string>();
    const origin = new URL(test.info().project.use.baseURL ?? 'http://localhost:3000').origin;

    for (const route of INDEXABLE_ROUTES) {
      await page.goto(route);
      const expectedUrl = `${origin}${route === '/' ? '/' : route}`;
      const title = await page.title();
      expect(title, route).toContain('MicroApp Studio');
      expect((title.match(/MicroApp Studio/g) ?? []).length, `${route} title: ${title}`).toBe(1);
      titles.add(title);

      const description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(description, route).toBeTruthy();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', expectedUrl);

      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
      await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
        'content',
        description ?? '',
      );
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', expectedUrl);
      await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
      await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
        'content',
        'MicroApp Studio',
      );
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'id_ID');

      const ogImages = page.locator('meta[property="og:image"]');
      const ogImageCount = await ogImages.count();
      for (let index = 0; index < ogImageCount; index += 1) {
        expect(await ogImages.nth(index).getAttribute('content')).not.toMatch(/^https?:\/\//);
      }
      const externalImages = await page.evaluate(() =>
        Array.from(document.querySelectorAll('img[src]'))
          .map((image) => image.getAttribute('src') ?? '')
          .filter((src) => /^https?:\/\//.test(src)),
      );
      expect(externalImages, route).toEqual([]);
    }
    expect(titles.size).toBe(INDEXABLE_ROUTES.length);
  });

  test('robots.txt disallows private paths and sitemap contains exactly the indexable URLs', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    const origin = new URL(page.url()).origin;

    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain('User-Agent: *');
    expect(robotsText).toContain('Allow: /');
    expect(robotsText).toContain('Disallow: /studio');
    expect(robotsText).toContain('Disallow: /api');
    expect(robotsText).toContain('Disallow: /a');
    expect(robotsText).toContain(`Sitemap: ${origin}/sitemap.xml`);

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()['content-type']).toContain('xml');
    const xml = await sitemap.text();
    const locations = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
    const expected = INDEXABLE_ROUTES.map((route) => `${origin}${route === '/' ? '/' : route}`);
    expect(locations.sort()).toEqual(expected.sort());
    expect(locations).toHaveLength(10);
    expect(xml).not.toContain('/a/');
    expect(xml).not.toContain('/studio');
    expect(xml).not.toContain('/login');
  });

  test('privacy and terms pages are factual and expose SUPPORT_EMAIL', async ({ page }) => {
    const supportEmail = process.env.SUPPORT_EMAIL ?? 'support@example.test';
    for (const route of ['/privacy', '/terms']) {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.locator(`a[href="mailto:${supportEmail}"]`).first()).toBeVisible();
      await expect(page.locator('body')).toContainText(supportEmail);
    }

    await page.goto('/privacy');
    const privacy = await page.locator('body').innerText();
    expect(privacy).toContain('HMAC-SHA256');
    expect(privacy).toContain('analytics');
    expect(privacy).toContain('cookie');
    expect(privacy).toContain('PostgreSQL');
    expect(privacy).toContain(copy.legal.privacy.disclaimer);

    await page.goto('/terms');
    const terms = await page.locator('body').innerText();
    expect(terms).toContain('50 aplikasi');
    expect(terms).toContain('5.000');
    expect(terms).toContain('20.000');
    expect(terms).toContain('honeypot');
    expect(terms).toContain(copy.legal.terms.disclaimer);
  });

  test('published public apps send X-Robots-Tag and meta robots noindex', async ({
    page,
    request,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('seo-noindex'));
    await page.goto('/studio/new?template=intake-klien');
    await page.getByRole('button', { name: 'Gunakan template ini' }).click();
    await expect(page).toHaveURL(/\/studio\/[0-9a-f-]+$/);
    const slug = `seo-noindex-${crypto.randomUUID().slice(0, 8)}`;
    await page.getByRole('button', { name: 'Terbitkan', exact: true }).click();
    const review = page.getByRole('dialog', { name: 'Terbitkan aplikasi' });
    await review.getByLabel('Slug publik').fill(slug);
    await review.getByRole('button', { name: 'Terbitkan sekarang', exact: true }).click();
    await expect(review.getByText('Aplikasi berhasil diterbitkan')).toBeVisible({
      timeout: 5_000,
    });

    const response = await request.get(`/a/${slug}`);
    expect(response.status()).toBe(200);
    expect(response.headers()['x-robots-tag']).toBe('noindex, nofollow');
    const responseMeta = await page.goto(`/a/${slug}`);
    expect(responseMeta?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
  });
});
