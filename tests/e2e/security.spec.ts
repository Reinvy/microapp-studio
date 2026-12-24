import { expect, test } from '@playwright/test';
import { copy } from '@/lib/copy';

const HTML_ROUTES = [
  '/',
  '/templates',
  '/templates/intake-klien',
  '/login',
  '/privacy',
  '/terms',
  '/route-tidak-ada',
];

test.describe('production security headers and CSP', () => {
  test('every HTML route gets a unique nonce, strict directives, and security headers', async ({
    request,
  }) => {
    const nonces = new Set<string>();
    const requestIds = new Set<string>();
    for (const route of HTML_ROUTES) {
      const response = await request.get(route);
      expect([200, 404], route).toContain(response.status());
      const headers = response.headers();
      const csp = headers['content-security-policy'];
      expect(csp, route).toBeTruthy();
      expect(csp, route).toContain("default-src 'self'");
      expect(csp, route).toContain("script-src 'self' 'nonce-");
      expect(csp, route).toContain("style-src 'self' 'unsafe-inline'");
      expect(csp, route).toContain("font-src 'self'");
      expect(csp, route).toContain("frame-ancestors 'none'");
      expect(csp, route).toContain("base-uri 'none'");
      expect(csp, route).toContain("form-action 'self'");
      expect(csp, route).toContain("object-src 'none'");
      expect(csp, route).not.toContain("'unsafe-eval'");
      const nonce = /'nonce-([^']+)'/.exec(csp ?? '')?.[1];
      expect(nonce, route).toBeTruthy();
      if (nonce) {
        expect(nonces.has(nonce), `${route} reused nonce`).toBe(false);
        nonces.add(nonce);
      }
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(headers['permissions-policy']).toBe(
        'camera=(), microphone=(), geolocation=()',
      );
      expect(headers['x-frame-options']).toBe('DENY');
      expect(headers['strict-transport-security']).toBe(
        'max-age=63072000; includeSubDomains; preload',
      );
      expect(headers['x-request-id']).toBeTruthy();
      if (headers['x-request-id']) {
        expect(requestIds.has(headers['x-request-id']), `${route} reused request id`).toBe(false);
        requestIds.add(headers['x-request-id']);
      }
    }
    expect(nonces.size).toBe(HTML_ROUTES.length);
  });

  test('browser executes nonce-protected JavaScript and hydrates interactive UI without CSP errors', async ({
    page,
  }) => {
    const cspErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' && /content security policy/i.test(message.text())) {
        cspErrors.push(message.text());
      }
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: copy.landing.heroTitle }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'Permintaan Booking' }).click();
    await expect(
      page.getByRole('tabpanel').getByRole('heading', { name: 'Permintaan Booking' }),
    ).toBeVisible();
    expect(cspErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
