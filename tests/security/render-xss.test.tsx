import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import {
  isAllowedImageUrl,
  isAllowedLinkUrl,
  validateDocument,
  type AppDocumentV2,
  type Collection,
} from '@/modules/apps/document';
import type { CanvasNode } from '@/modules/apps/node-schema';
import { createFieldNodeFromField, createNode } from '@/modules/canvas/factories';

const PAGE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

function maliciousDocument(): AppDocumentV2 {
  const collection: Collection = {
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
  const nameField = collection.fields[0]!;
  const recordsId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5';

  const nodes: CanvasNode[] = [
    createNode('heading', {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      props: { text: '<img src=x onerror=alert(1)>', level: 1 },
    }),
    createNode('text', {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
      props: { body: '<script>alert("x")</script> & <b>teks</b>' },
    }),
    createNode('callout', {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
      props: {
        tone: 'note',
        title: '<svg onload=alert(1)>',
        body: '<iframe src="javascript:alert(1)"></iframe>',
        showIcon: false,
      },
    }),
    createNode('form', {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4',
      props: {
        collectionKey: 'koleksi',
        submitLabel: '<script>alert(1)</script>',
        successTitle: 'Sukses',
        successText: 'Diterima',
      },
      children: [createFieldNodeFromField(nameField)],
    }),
    createNode('records', {
      id: recordsId,
      props: {
        collectionKey: 'koleksi',
        columns: ['nama', 'pilihan'],
        limit: 5,
        layout: 'table',
        emptyText: 'Kosong',
      },
    }),
    createNode('link', {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6',
      props: {
        label: '<img src=x onerror=alert(1)>',
        target: { type: 'url', url: 'https://example.com/?q="><script>' },
      },
    }),
  ];

  return {
    schemaVersion: 2,
    theme: 'light',
    collections: [collection],
    pages: [{ id: PAGE_ID, path: '', title: 'Judul <script>alert(1)</script>', width: 'narrow', nodes }],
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

describe('render XSS and CSS/URL injection hardening', () => {
  it('escapes malicious document and record data without executable elements', () => {
    const doc = maliciousDocument();
    const recordsNode = doc.pages[0]!.nodes.find((n) => n.type === 'records')!;
    const { container } = render(
      <AppRenderer
        document={doc}
        pageId={PAGE_ID}
        mode="preview"
        recordsByNode={{
          [recordsNode.id]: [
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

  it('rejects dangerous URL schemes and non-https image URLs', () => {
    expect(isAllowedLinkUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedLinkUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isAllowedLinkUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedLinkUrl('http://example.com')).toBe(false);
    expect(isAllowedLinkUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isAllowedLinkUrl('https://example.com/path')).toBe(true);
    expect(isAllowedLinkUrl('mailto:hello@example.com')).toBe(true);
    expect(isAllowedLinkUrl('tel:+62-812-3456-7890')).toBe(true);

    expect(isAllowedImageUrl('http://evil.test/x.svg')).toBe(false);
    expect(isAllowedImageUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedImageUrl('data:image/svg+xml,<svg/>')).toBe(false);
    expect(isAllowedImageUrl('https://images.example.test/a.jpg')).toBe(true);
  });

  it('rejects CSS-injection strings and unknown style keys at the document schema boundary', () => {
    const doc = maliciousDocument();
    const heading = doc.pages[0]!.nodes[0]!;

    const badColor = structuredClone(doc);
    badColor.pages[0]!.nodes[0] = {
      ...heading,
      style: { backgroundColor: 'url(https://evil.test/track.png)' },
    };
    expect(validateDocument(badColor).ok).toBe(false);

    const badHex = structuredClone(doc);
    badHex.pages[0]!.nodes[0] = {
      ...heading,
      style: { color: '#ffffff; position: fixed; inset: 0' },
    };
    expect(validateDocument(badHex).ok).toBe(false);

    const rawCssProp = structuredClone(doc);
    rawCssProp.pages[0]!.nodes[0] = {
      ...heading,
      style: { cssText: 'background: url(evil)' } as never,
    };
    expect(validateDocument(rawCssProp).ok).toBe(false);

    const evilImage = structuredClone(doc);
    evilImage.pages[0]!.nodes.push(
      createNode('image', {
        props: { source: 'url', url: 'javascript:alert(1)', alt: 'x', decorative: false },
      }),
    );
    const parsed = validateDocument(evilImage);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const { container } = render(
      <AppRenderer document={parsed.document} mode="public" form={{ mode: 'preview' }} />,
    );
    expect(container.querySelector('img[src^="javascript:"]')).toBeNull();
  });

  it('has no raw HTML injection or dynamic code execution calls in application sources', () => {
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
