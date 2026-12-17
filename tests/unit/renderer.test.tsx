import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppRenderer } from '@/components/app-renderer/AppRenderer.client';
import { copy } from '@/lib/copy';
import type { AppDocumentV1, Block, Collection, Page } from '@/modules/apps/document';
import type { PublicFormState } from '@/modules/records/fields';

const PAGE_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const PAGE_2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const BLOCK_HEADING = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const BLOCK_TEXT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const BLOCK_CALLOUT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3';
const BLOCK_DIVIDER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4';
const BLOCK_FORM = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5';
const BLOCK_RECORDS = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6';
const BLOCK_LINK_PAGE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb7';
const BLOCK_LINK_URL = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb8';

const collection: Collection = {
  key: 'koleksi',
  name: 'Koleksi',
  publicRead: true,
  fields: [
    { key: 'nama', label: 'Nama', type: 'text', required: true },
    { key: 'email', label: 'Email', type: 'email', required: false },
    { key: 'panjang', label: 'Catatan panjang', type: 'longText', required: false },
    { key: 'angka', label: 'Angka', type: 'number', required: false },
    { key: 'pilihan', label: 'Pilihan', type: 'select', required: false, options: ['Satu', 'Dua'] },
    { key: 'tanggal', label: 'Tanggal', type: 'date', required: false },
    { key: 'centang', label: 'Centang', type: 'checkbox', required: false },
    { key: 'website_url', label: 'Website', type: 'text', required: false },
  ],
};

function formBlock(id: string, collectionKey: string): Block {
  return {
    id,
    type: 'form',
    collectionKey,
    submitLabel: 'Kirim Data',
    successTitle: 'Sukses',
    successText: 'Data diterima.',
    privacyNote: 'Catatan privasi.',
  };
}

function recordsBlock(id: string, collectionKey: string): Block {
  return {
    id,
    type: 'records',
    collectionKey,
    columns: ['nama', 'pilihan'],
    limit: 5,
    emptyText: 'Belum ada data.',
  };
}

function buildDocument(): AppDocumentV1 {
  const page1: Page = {
    id: PAGE_1,
    path: '',
    title: 'Judul Halaman',
    width: 'narrow',
    blocks: [
      { id: BLOCK_HEADING, type: 'heading', text: 'Subjudul Dua', level: 2 },
      { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb9', type: 'heading', text: 'Subjudul Tiga', level: 3 },
      {
        id: BLOCK_TEXT,
        type: 'text',
        body: 'Baris satu\nBaris dua <script>alert("x")</script>',
      },
      { id: BLOCK_CALLOUT, type: 'callout', tone: 'warning', title: 'Peringatan', body: 'Isi peringatan' },
      { id: BLOCK_DIVIDER, type: 'divider' },
      formBlock(BLOCK_FORM, 'koleksi'),
      recordsBlock(BLOCK_RECORDS, 'koleksi'),
      {
        id: BLOCK_LINK_PAGE,
        type: 'link',
        label: 'Ke halaman dua',
        target: { type: 'page', pageId: PAGE_2 },
      },
      {
        id: BLOCK_LINK_URL,
        type: 'link',
        label: 'Situs eksternal',
        target: { type: 'url', url: 'https://example.com' },
      },
    ],
  };
  const page2: Page = {
    id: PAGE_2,
    path: 'kedua',
    title: 'Halaman Dua',
    width: 'wide',
    blocks: [],
  };
  return {
    schemaVersion: 1,
    theme: 'paper',
    collections: [collection],
    pages: [page1, page2],
  };
}

function renderPreview(document = buildDocument()) {
  const onNavigate = vi.fn();
  const onSubmit = vi.fn();
  const view = render(
    <AppRenderer
      document={document}
      pageId={PAGE_1}
      recordsByCollection={{
        koleksi: [
          { id: 'rec-1', data: { nama: 'Dewi <b>x</b>', pilihan: 'Satu' } },
          { id: 'rec-2', data: { nama: 'Raka', pilihan: null } },
        ],
      }}
      navigation={{ mode: 'preview', onNavigate }}
      form={{ mode: 'preview', onSubmit }}
    />,
  );
  return { ...view, onNavigate, onSubmit };
}

describe('AppRenderer semantic rendering', () => {
  it('renders one h1, heading levels, escaped text, callout, divider, records, and links', () => {
    const { container, onNavigate } = renderPreview();
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Judul Halaman' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Subjudul Dua' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Subjudul Tiga' })).toBeInTheDocument();

    const textBlock = screen.getByText(/Baris satu/);
    expect(textBlock.textContent).toContain('Baris satu\nBaris dua <script>alert("x")</script>');
    expect(container.querySelector('script')).toBeNull();
    expect(textBlock.innerHTML).not.toContain('<script>');

    const note = screen.getByRole('note');
    expect(note).toHaveTextContent(copy.renderer.calloutLabels.warning);
    expect(note).toHaveTextContent('Peringatan');
    expect(note).toHaveTextContent('Isi peringatan');
    expect(container.querySelector('hr')).not.toBeNull();

    const table = screen.getByRole('table', { name: 'Tabel Koleksi' });
    expect(within(table).getByRole('columnheader', { name: 'Nama' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Pilihan' })).toBeInTheDocument();
    expect(within(table).getByText('Dewi <b>x</b>')).toBeInTheDocument();
    expect(table.innerHTML).not.toContain('<b>x</b>');
    expect(within(table).getByText(copy.common.emptyValue)).toBeInTheDocument();

    const cards = screen.getByRole('list', { name: 'Koleksi' });
    expect(within(cards).getByText('Dewi <b>x</b>')).toBeInTheDocument();
    expect(within(cards).getByText('Raka')).toBeInTheDocument();

    const external = screen.getByRole('link', { name: 'Situs eksternal' });
    expect(external).toHaveAttribute('href', 'https://example.com');
    expect(external).toHaveAttribute('target', '_blank');
    expect(external).toHaveAttribute('rel', 'noopener noreferrer nofollow');

    const internal = screen.getByRole('link', { name: 'Ke halaman dua' });
    fireEvent.click(internal);
    expect(onNavigate).toHaveBeenCalledWith(PAGE_2);
  });

  it('uses next/link paths in public navigation mode', () => {
    const document = buildDocument();
    render(
      <AppRenderer
        document={document}
        pageId={PAGE_1}
        navigation={{ mode: 'public', basePath: '/a/demo' }}
        form={{ mode: 'preview' }}
      />,
    );
    expect(screen.getByRole('link', { name: 'Ke halaman dua' })).toHaveAttribute(
      'href',
      '/a/demo/kedua',
    );
  });

  it('renders empty record copy and missing reference messages in preview', () => {
    const document = buildDocument();
    const page = document.pages[0]!;
    const missingDocument: AppDocumentV1 = {
      ...document,
      collections: [],
      pages: [
        {
          ...page,
          title: 'Referensi Hilang',
          blocks: [
            formBlock(BLOCK_FORM, 'tidak_ada'),
            recordsBlock(BLOCK_RECORDS, 'tidak_ada'),
            {
              id: BLOCK_LINK_PAGE,
              type: 'link',
              label: 'Tautan hilang',
              target: { type: 'page', pageId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1' },
            },
          ],
        },
        document.pages[1]!,
      ],
    };
    const { rerender } = render(
      <AppRenderer
        document={missingDocument}
        pageId={PAGE_1}
        navigation={{ mode: 'preview', onNavigate: vi.fn() }}
        form={{ mode: 'preview' }}
      />,
    );
    expect(screen.getAllByText(copy.renderer.missingCollection)).toHaveLength(2);
    expect(screen.getByText(copy.renderer.missingLinkPage)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Tautan hilang' })).toBeNull();

    const emptyDocument = buildDocument();
    rerender(
      <AppRenderer
        document={emptyDocument}
        pageId={PAGE_1}
        navigation={{ mode: 'preview', onNavigate: vi.fn() }}
        form={{ mode: 'preview' }}
      />,
    );
    expect(screen.getByText('Belum ada data.')).toBeInTheDocument();
  });

  it('renders form fields in order with prefixed unique names and honeypot', () => {
    const { container } = renderPreview();
    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    if (!form) return;
    expect(form).toHaveAttribute('novalidate');
    const controls = Array.from(form.querySelectorAll('input, textarea, select')).filter(
      (element) => element.getAttribute('type') !== 'hidden',
    );
    const names = controls.map((element) => element.getAttribute('name'));
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain('field__website_url');
    expect(names).toContain('website_url');
    expect(names).toContain('field__nama');
    expect(names).toContain('field__email');
    expect(names).toContain('field__panjang');
    expect(names.filter((name) => name !== 'website_url')).toEqual(
      collection.fields.map((field) => `field__${field.key}`),
    );
    expect(within(form).getByRole('button', { name: 'Kirim Data' })).toBeInTheDocument();
    expect(screen.getByText('Catatan privasi.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nama')).toBeRequired();
  });

  it('validates preview submission locally, focuses the first error, and then shows inline success', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderPreview();
    const submit = screen.getByRole('button', { name: 'Kirim Data' });
    await user.click(submit);

    expect(onSubmit).not.toHaveBeenCalled();
    const nama = screen.getByLabelText('Nama');
    expect(nama).toHaveAttribute('aria-invalid', 'true');
    const describedBy = nama.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy ?? '')).toHaveTextContent(copy.validation.field.required);
    expect(nama).toHaveFocus();
    expect(screen.getByText(copy.renderer.validationSummary)).toBeInTheDocument();

    await user.type(nama, 'Budi');
    await user.selectOptions(screen.getByLabelText('Pilihan'), 'Dua');
    await user.click(screen.getByRole('button', { name: 'Kirim Data' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submission = onSubmit.mock.calls[0]?.[0] as {
      collectionKey: string;
      data: Record<string, unknown>;
    };
    expect(submission.collectionKey).toBe('koleksi');
    expect(submission.data).toMatchObject({
      nama: 'Budi',
      pilihan: 'Dua',
      email: null,
      panjang: null,
      angka: null,
      tanggal: null,
      centang: false,
      website_url: null,
    });
    expect(screen.getByText('Sukses')).toBeInTheDocument();
    expect(screen.getByText('Data diterima.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kirim Data' })).toBeNull();
    expect(document.querySelector('[aria-live="polite"]')).not.toBeNull();
  });

  it('supports public server-action adapter validation and server errors', async () => {
    const user = userEvent.setup();
    const action = vi.fn(
      async (_state: PublicFormState, formData: FormData): Promise<PublicFormState> => {
        const value = formData.get('field__nama');
        if (value === 'Ditolak') {
          return { status: 'error', fieldErrors: { nama: 'Nama ditolak server.' } };
        }
        return { status: 'success' };
      },
    );
    const document: AppDocumentV1 = {
      schemaVersion: 1,
      theme: 'lacquer',
      collections: [
        {
          key: 'koleksi',
          name: 'Koleksi',
          publicRead: false,
          fields: [{ key: 'nama', label: 'Nama', type: 'text', required: true }],
        },
      ],
      pages: [
        {
          id: PAGE_1,
          path: '',
          title: 'Form Publik',
          width: 'narrow',
          blocks: [formBlock(BLOCK_FORM, 'koleksi')],
        },
      ],
    };

    const { container } = render(
      <AppRenderer
        document={document}
        pageId={PAGE_1}
        navigation={{ mode: 'public', basePath: '/a/demo' }}
        form={{ mode: 'public', slug: 'demo', action }}
      />,
    );

    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    expect(form?.querySelector('input[name="__app_slug"]')).toHaveValue('demo');
    expect(form?.querySelector('input[name="__page_id"]')).toHaveValue(PAGE_1);
    expect(form?.querySelector('input[name="__block_id"]')).toHaveValue(BLOCK_FORM);

    await user.click(screen.getByRole('button', { name: 'Kirim Data' }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Nama')).toHaveFocus();
    expect(screen.getByText(copy.validation.field.required)).toBeInTheDocument();

    const nama = screen.getByLabelText('Nama');
    await user.type(nama, 'Ditolak');
    await user.click(screen.getByRole('button', { name: 'Kirim Data' }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Nama ditolak server.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nama')).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(screen.getByLabelText('Nama')).toHaveFocus());

    await user.clear(screen.getByLabelText('Nama'));
    await user.type(screen.getByLabelText('Nama'), 'Valid');
    await user.click(screen.getByRole('button', { name: 'Kirim Data' }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Sukses')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kirim Data' })).toBeNull();
  });
});
