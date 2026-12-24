import { expect, test } from '@playwright/test';
import {
  appRecordCount,
  createAppFromTemplate,
  loginWithMagicLink,
  publishEditorApp,
  publishedVersionId,
  seedTestRecords,
  uniqueEmail,
} from './helpers';

test.describe('public runtime data privacy', () => {
  test('published HTML and RSC payload never include private collection records', async ({
    page,
    request,
  }) => {
    await loginWithMagicLink(page, uniqueEmail('privacy-owner'));
    const appId = await createAppFromTemplate(page, 'intake-klien');
    const slug = `privasi-${crypto.randomUUID().slice(0, 8)}`;
    await publishEditorApp(page, slug);

    const versionId = await publishedVersionId(appId);
    expect(versionId).not.toBeNull();
    if (!versionId) return;

    const sentinel = `SENTINEL_RAHASIA_${crypto.randomUUID()}`;
    await seedTestRecords(appId, versionId, 'intake_klien', [
      {
        data: {
          nama: 'Rekaman Privat',
          email: `${sentinel}@example.test`,
          jenis_layanan: 'Situs web',
        },
        createdAt: new Date().toISOString(),
      },
    ]);
    expect(await appRecordCount(appId)).toBe(1);

    const htmlResponse = await request.get(`/a/${slug}`);
    expect(htmlResponse.status()).toBe(200);
    const html = await htmlResponse.text();
    expect(html).toContain('Intake Klien');
    expect(html).not.toContain(sentinel);

    const rscResponse = await request.get(`/a/${slug}`, { headers: { RSC: '1' } });
    expect(rscResponse.status()).toBe(200);
    expect(await rscResponse.text()).not.toContain(sentinel);

    // The public page must not reference the owner's record either.
    expect(html).not.toContain('Rekaman Privat');
  });
});
