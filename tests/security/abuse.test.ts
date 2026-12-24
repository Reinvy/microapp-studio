import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from '@/db/client';
import { copy } from '@/lib/copy';
import { validateDocument, isAllowedLinkUrl } from '@/modules/apps/document';
import { createApp, loadDraft } from '@/modules/apps/server/apps';
import { publishApp } from '@/modules/apps/server/publish';
import { insertTestUser, resetDatabase } from '../helpers/reset-db';
import {
  HONEYPOT_FIELD_NAME,
  PUBLIC_FORM_HIDDEN_FIELDS,
} from '@/modules/records/fields';
import { submitPublicForm } from '@/modules/records/server/submissions';
import { intakeKlienDocument } from '@/templates/intake-klien';
import { consumeMagicLinkRateLimits, buildRateLimitKey, getClientIp } from '@/modules/security/rate-limit';

const NOW = new Date('2026-04-01T10:00:00.000Z');
const PAGE_ID = '10000000-0000-4000-8000-000000000001';
const FORM_BLOCK_ID = '10000000-0000-4000-8000-000000000014';

function headers(ip = '203.0.113.50'): Headers {
  return new Headers({ 'x-forwarded-for': ip });
}

function validForm(slug: string, extra: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set(PUBLIC_FORM_HIDDEN_FIELDS.slug, slug);
  data.set(PUBLIC_FORM_HIDDEN_FIELDS.pageId, PAGE_ID);
  data.set(PUBLIC_FORM_HIDDEN_FIELDS.blockId, FORM_BLOCK_ID);
  data.set('field__nama', 'Pengguna Uji');
  data.set('field__email', 'pengguna@example.test');
  data.set('field__jenis_layanan', 'Situs web');
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
}

async function publishTemplate(ownerId: string, slug: string): Promise<string> {
  const created = await createApp(ownerId, 'intake-klien');
  if (!created.ok) throw new Error('create app failed');
  const published = await publishApp(ownerId, created.data.id, { slug });
  if (!published.ok) throw new Error('publish failed');
  return created.data.id;
}

async function recordCount(appId: string): Promise<number> {
  const rows = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM app_records WHERE app_id = ${appId}
  `;
  return rows[0]?.count ?? 0;
}

beforeEach(async () => {
  await resetDatabase();
  await insertTestUser('user-1', 'owner@example.test');
});

describe('abuse controls and input limits', () => {
  it('drops honeypot and oversized payloads without storing records', async () => {
    const appId = await publishTemplate('user-1', 'abuse-honeypot');
    const honeypot = validForm('abuse-honeypot', { [HONEYPOT_FIELD_NAME]: 'https://spam.example' });
    const trapResult = await submitPublicForm({
      headers: headers(),
      formData: honeypot,
      now: NOW,
    });
    expect(trapResult).toEqual({ status: 'success' });
    expect(await recordCount(appId)).toBe(0);

    const oversized = validForm('abuse-honeypot', { 'field__catatan': 'x'.repeat(33 * 1024) });
    const oversizedResult = await submitPublicForm({
      headers: headers('203.0.113.51'),
      formData: oversized,
      now: NOW,
    });
    expect(oversizedResult).toEqual({
      status: 'error',
      formError: copy.publicForm.payloadTooLarge,
    });
    expect(await recordCount(appId)).toBe(0);
  });

  it('enforces per-IP/app rate limits using HMAC keys without storing raw identifiers', async () => {
    const appId = await publishTemplate('user-1', 'abuse-rate-limit');
    for (let index = 0; index < 10; index += 1) {
      const result = await submitPublicForm({
        headers: headers('203.0.113.52'),
        formData: validForm('abuse-rate-limit'),
        now: NOW,
      });
      expect(result).toEqual({ status: 'success' });
    }
    expect(await recordCount(appId)).toBe(10);

    const blocked = await submitPublicForm({
      headers: headers('203.0.113.52'),
      formData: validForm('abuse-rate-limit'),
      now: NOW,
    });
    expect(blocked).toEqual({
      status: 'error',
      formError: copy.publicForm.rateLimited,
    });
    expect(await recordCount(appId)).toBe(10);

    const rows = await sql<{ scope: string; key: string; count: number }[]>`
      SELECT scope, key, count FROM rate_limits ORDER BY scope
    `;
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.key).toMatch(/^[0-9a-f]{64}$/);
      expect(row.key).not.toContain('203.0.113.52');
    }
    const serialized = JSON.stringify(rows);
    expect(serialized).not.toContain('203.0.113.52');
    expect(serialized).not.toContain('pengguna@example.test');
  });

  it('limits magic-link requests per email and IP with hashed keys', async () => {
    const first = await consumeMagicLinkRateLimits({
      email: 'Spam@Example.com',
      headers: headers('198.51.100.9'),
      now: NOW,
    });
    expect(first.allowed).toBe(true);
    for (let index = 0; index < 4; index += 1) {
      const result = await consumeMagicLinkRateLimits({
        email: 'spam@example.com',
        headers: headers('198.51.100.9'),
        now: NOW,
      });
      expect(result.allowed).toBe(true);
    }
    const sixth = await consumeMagicLinkRateLimits({
      email: 'spam@example.com',
      headers: headers('198.51.100.9'),
      now: NOW,
    });
    expect(sixth.allowed).toBe(false);
    const rows = await sql<{ scope: string; key: string }[]>`
      SELECT scope, key FROM rate_limits ORDER BY scope
    `;
    for (const row of rows) {
      expect(row.key).not.toContain('spam@example.com');
      expect(row.key).not.toContain('198.51.100.9');
      expect(row.key).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(rows.some((row) => row.key === buildRateLimitKey('magic-link-email', 'spam@example.com'))).toBe(
      true,
    );
  });

  it('rejects dangerous link schemes, unknown properties, and oversized documents', async () => {
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'http://127.0.0.1/admin',
      'vbscript:msgbox(1)',
    ]) {
      expect(isAllowedLinkUrl(url), url).toBe(false);
    }
    expect(isAllowedLinkUrl('https://example.com')).toBe(true);
    expect(isAllowedLinkUrl('mailto:hi@example.test')).toBe(true);
    expect(isAllowedLinkUrl('tel:+628123456789')).toBe(true);

    const created = await createApp('user-1', 'intake-klien');
    if (!created.ok) throw new Error('create app failed');
    const draft = await loadDraft('user-1', created.data.id);
    if (!draft.ok) throw new Error('load draft failed');
    const unknownProperty = structuredClone(draft.data.document) as unknown as Record<string, unknown>;
    const firstPage = (unknownProperty.pages as Record<string, unknown>[])[0];
    if (!firstPage) throw new Error('missing page');
    const firstNode = (firstPage.nodes as Record<string, unknown>[])[0];
    if (!firstNode) throw new Error('missing node');
    firstNode.html = '<script>alert(1)</script>';
    const unknownResult = validateDocument(unknownProperty);
    expect(unknownResult.ok).toBe(false);

    const large = structuredClone(intakeKlienDocument);
    const hugeBody = 'x'.repeat(2000);
    large.pages = Array.from({ length: 8 }, (_, pageIndex) => ({
      id: randomUUID(),
      path: pageIndex === 0 ? '' : `halaman-${pageIndex + 1}`,
      title: `Halaman ${pageIndex + 1}`,
      width: 'narrow' as const,
      blocks: Array.from({ length: 40 }, () => ({
        id: randomUUID(),
        type: 'text' as const,
        body: hugeBody,
      })),
    }));
    const largeResult = validateDocument(large);
    expect(largeResult.ok).toBe(false);
    if (!largeResult.ok) {
      expect(largeResult.issues.some((issue) => issue.code === 'document_too_large')).toBe(true);
    }
  });

  it('resists client IP spoofing via rotated leftmost X-Forwarded-For chains', async () => {
    for (let index = 0; index < 30; index += 1) {
      const spoofedHeaders = new Headers({
        'x-forwarded-for': `198.51.100.${index}, 203.0.113.250`,
      });
      expect(getClientIp(spoofedHeaders)).toBe('203.0.113.250');
    }

    const first = await consumeMagicLinkRateLimits({
      email: 'attacker-one@example.com',
      headers: new Headers({ 'x-forwarded-for': '198.51.100.1, 203.0.113.251' }),
      now: NOW,
    });
    expect(first.ip.count).toBe(1);

    for (let index = 2; index <= 20; index += 1) {
      const decision = await consumeMagicLinkRateLimits({
        email: `attacker-${index}@example.com`,
        headers: new Headers({ 'x-forwarded-for': `198.51.100.${index}, 203.0.113.251` }),
        now: NOW,
      });
      expect(decision.allowed).toBe(true);
    }
    const blocked = await consumeMagicLinkRateLimits({
      email: 'attacker-21@example.com',
      headers: new Headers({ 'x-forwarded-for': '198.51.100.99, 203.0.113.251' }),
      now: NOW,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.ip.count).toBe(21);
  });
});
