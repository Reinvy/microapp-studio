import { describe, expect, it } from 'vitest';
import { AppRenderer } from '@/components/app-renderer/AppRenderer.client';
import { isAllowedLinkUrl, type AppDocumentV1, type Collection } from '@/modules/apps/document';
import { render, screen } from '@testing-library/react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PAGE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const BLOCK_HEADING = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const BLOCK_TEXT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const BLOCK_CALLOUT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3';
const BLOCK_FORM = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4';
const BLOCK_RECORDS = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5';
const BLOCK_LINK = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6';

const maliciousCollection: Collection = {
  key: 'koleksi',
  name: 'Koleksi <script>alert("x")</script>',
  publicRead: true,
  fields: [
    {
      key: 'nama',
      label: 'Nama <img src=x onerror=alert(1)>',
      type: 'text',
      required: true,
    },
    {
      key: 'pilihan',
      label: 'Pilihan',
      type: 'select',
      required: false,
      options: ['<script>alert(1)</script>', 'Aman'],
    },
  ],
};

function maliciousDocument(): AppDocumentV1 {
  return {
    schemaVersion: 1,
    theme: 'lacquer',
    collections: [maliciousCollection],
    pages: [
      {
        id: PAGE_ID,
        path: '',
        title: 'Judul <script>alert(1)</script>',
        width: 'narrow',
        blocks: [
          { id: BLOCK_HEADING, type: 'heading', text: '<img src=x onerror=alert(1)>', level: 2 },
          { id: BLOCK_TEXT, type: 'text', body: '<script>alert("x")</script> & <b>teks</b>' },
          {
            id: BLOCK_CALLOUT,
            type: 'callout',
            tone: 'note',
            title: '<svg onload=alert(1)>',
            body: '<iframe src="javascript:alert(1)"></iframe>',
          },
          {
            id: BLOCK_FORM,
            type: 'form',
            collectionKey: 'koleksi',
            submitLabel: '<script>alert(1)</script>',
            successTitle: 'Sukses',
            successText: 'Diterima',
          },
          {
            id: BLOCK_RECORDS,
            type: 'records',
            collectionKey: 'koleksi',
            columns: ['nama', 'pilihan'],
            limit: 5,
            emptyText: 'Kosong',
          },
          {
            id: BLOCK_LINK,
            type: 'link',
            label: '<img src=x onerror=alert(1)>',
            target: { type: 'url', url: 'https://example.com/?q="><script>' },
          },
        ],
      },
    ],
  };
}

function listSourceFiles(directory: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) result.push(...listSourceFiles(path));
    else if (/\.(?:ts|tsx)$/.test(path)) result.push(path);
  }
  return result;
}

describe('render XSS hardening', () => {
  it('escapes malicious document and record data without executable elements', () => {
    const { container } = render(
      <AppRenderer
        document={maliciousDocument()}
        pageId={PAGE_ID}
        recordsByCollection={{
          koleksi: [
            {
              id: 'record-1',
              data: {
                nama: '<img src=x onerror=alert(1)>',
                pilihan: '<script>alert(1)</script>',
              },
            },
          ],
        }}
        navigation={{ mode: 'preview', onNavigate: () => undefined }}
        form={{ mode: 'preview' }}
      />,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
    expect(container.querySelector('[onload]')).toBeNull();
    expect(container.innerHTML).not.toContain('<script>');
    expect(container.innerHTML).not.toContain('<img');
    expect(container.textContent).toContain('<script>alert("x")</script>');
    const external = screen.getByRole('link', { name: /<img/i });
    expect(external).toHaveAttribute('rel', 'noopener noreferrer nofollow');
    expect(external).toHaveAttribute('target', '_blank');
  });

  it('rejects dangerous URL schemes and accepts only allow-listed link schemes', () => {
    expect(isAllowedLinkUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedLinkUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isAllowedLinkUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedLinkUrl('http://example.com')).toBe(false);
    expect(isAllowedLinkUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isAllowedLinkUrl('https://example.com/path')).toBe(true);
    expect(isAllowedLinkUrl('mailto:hello@example.com')).toBe(true);
    expect(isAllowedLinkUrl('tel:+62-812-3456-7890')).toBe(true);
  });

  it('has no dangerouslySetInnerHTML or inline HTML injection in application sources', () => {
    const files = listSourceFiles(resolve(process.cwd(), 'src'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toContain('dangerouslySetInnerHTML');
      expect(source, file).not.toMatch(/\bnew\s+Function\s*\(/);
      expect(source, file).not.toMatch(/\beval\s*\(/);
    }
  });
});
