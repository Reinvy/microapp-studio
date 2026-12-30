import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import { copy } from '@/lib/copy';
import type { AppDocumentV2, Collection, Field } from '@/modules/apps/document';
import { createFieldNodeFromField, createNode } from '@/modules/canvas/factories';
import {
  COMPONENT_TYPES,
  isContainerComponentType,
} from '@/modules/apps/node-schema';
import type { CanvasNode, FormFieldNodeType } from '@/modules/apps/node-schema';
import { FormFieldControl } from '@/components/app-renderer/FormFieldControl.client';

const PAGE_HOME_ID = '11111111-1111-4111-8111-111111111111';
const PAGE_TWO_ID = '22222222-2222-4222-8222-222222222222';

const TEXT_FIELD: Field = {
  key: 'nama',
  label: 'Nama lengkap',
  type: 'text',
  required: true,
};
const EMAIL_FIELD: Field = {
  key: 'email',
  label: 'Email',
  type: 'email',
  required: true,
};
const SELECT_FIELD: Field = {
  key: 'paket',
  label: 'Paket',
  type: 'select',
  required: true,
  options: ['Dasar', 'Pro'],
};
const CHECK_FIELD: Field = {
  key: 'setuju',
  label: 'Setuju',
  type: 'checkbox',
  required: true,
};
const NOTE_FIELD: Field = {
  key: 'catatan',
  label: 'Catatan',
  type: 'longText',
  required: false,
};

const PUBLIC_COLLECTION: Collection = {
  key: 'pesanan',
  name: 'Pesanan',
  publicRead: true,
  fields: [TEXT_FIELD, EMAIL_FIELD, SELECT_FIELD, CHECK_FIELD, NOTE_FIELD],
};

const PRIVATE_COLLECTION: Collection = {
  key: 'rahasia',
  name: 'Data Rahasia',
  publicRead: false,
  fields: [{ key: 'rahasia', label: 'Rahasia', type: 'text', required: false }],
};

function baseDocument(nodes: CanvasNode[], collections: Collection[] = [PUBLIC_COLLECTION]): AppDocumentV2 {
  return {
    schemaVersion: 2,
    theme: 'light',
    collections,
    pages: [
      {
        id: PAGE_HOME_ID,
        path: '',
        title: 'Halaman Utama',
        width: 'wide',
        nodes,
      },
      {
        id: PAGE_TWO_ID,
        path: 'tentang',
        title: 'Tentang Kami',
        width: 'wide',
        nodes: [createNode('text', { props: { body: 'Isi halaman kedua' } })],
      },
    ],
  };
}

describe('AppRenderer V2 tree', () => {
  it('renders all 30 component types with data-node-id, data-node-type and container markers', () => {
    const fieldNodes = [
      createFieldNodeFromField(TEXT_FIELD),
      createFieldNodeFromField(EMAIL_FIELD),
      createFieldNodeFromField(SELECT_FIELD),
      createFieldNodeFromField(CHECK_FIELD),
      createFieldNodeFromField(NOTE_FIELD),
      createFieldNodeFromField({ key: 'jumlah', label: 'Jumlah', type: 'number', required: false }),
      createFieldNodeFromField({ key: 'tanggal', label: 'Tanggal', type: 'date', required: false }),
      createNode('fieldRadio', { props: { fieldKey: 'metode' } }),
    ];
    const formNode = createNode('form', {
      props: { collectionKey: 'pesanan', submitLabel: 'Kirim permintaan' },
      children: fieldNodes,
    });
    const others = COMPONENT_TYPES.filter(
      (type) => type !== 'form' && !type.startsWith('field'),
    ).map((type) => createNode(type, { props: {} }));

    PUBLIC_COLLECTION.fields = [
      TEXT_FIELD,
      EMAIL_FIELD,
      SELECT_FIELD,
      CHECK_FIELD,
      NOTE_FIELD,
      { key: 'jumlah', label: 'Jumlah', type: 'number', required: false },
      { key: 'tanggal', label: 'Tanggal', type: 'date', required: false },
      { key: 'metode', label: 'Metode', type: 'select', required: false, options: ['Pos', 'Kurir'] },
    ];
    const doc = baseDocument([formNode, ...others]);
    const { container } = render(
      <AppRenderer
        document={doc}
        mode="preview"
        previewWidth={1280}
        navigation={{ mode: 'preview', onNavigate: () => undefined }}
        form={{ mode: 'preview' }}
      />,
    );

    for (const type of COMPONENT_TYPES) {
      const matches = container.querySelectorAll(`[data-node-type="${type}"]`);
      expect(matches.length, `expected component ${type} to render`).toBeGreaterThan(0);
      for (const el of Array.from(matches)) {
        expect(el.getAttribute('data-node-id')).toBeTruthy();
        if (isContainerComponentType(type)) {
          expect(el.getAttribute('data-node-container')).toBe('true');
        }
      }
    }
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('guarantees a single H1 on public pages and renders h2 without H1 when embedded', () => {
    const h1A = createNode('heading', { props: { text: 'Judul Satu', level: 1 } });
    const h1B = createNode('heading', { props: { text: 'Judul Dua', level: 1 } });
    const doc = baseDocument([h1A, h1B]);

    const { container, unmount } = render(<AppRenderer document={doc} mode="public" previewWidth={1280} />);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelector('h1')).toHaveTextContent('Judul Satu');
    expect(screen.getByText('Judul Dua').tagName).toBe('H2');
    unmount();

    const { container: embeddedContainer } = render(
      <AppRenderer document={doc} mode="public" embedded previewWidth={1280} />,
    );
    expect(embeddedContainer.querySelectorAll('h1')).toHaveLength(0);
    expect(embeddedContainer.querySelectorAll('h2').length).toBeGreaterThanOrEqual(2);
  });

  it('renders a visually hidden fallback h1 when page has no level-1 heading', () => {
    const doc = baseDocument([createNode('text', { props: { body: 'Konten saja' } })]);
    const { container } = render(<AppRenderer document={doc} mode="public" previewWidth={1280} />);
    const h1 = container.querySelector('h1');
    expect(h1).not.toBeNull();
    expect(h1).toHaveTextContent('Halaman Utama');
  });

  it('never renders private collection records or counts in public even if recordsByNode is passed', () => {
    const recordsNode = createNode('records', {
      props: {
        collectionKey: 'rahasia',
        columns: ['rahasia'],
        limit: 5,
        emptyText: 'Belum ada',
      },
    });
    const statNode = createNode('stat', {
      props: { collectionKey: 'rahasia', label: 'Total rahasia' },
    });
    const doc = baseDocument([recordsNode, statNode], [PRIVATE_COLLECTION]);

    const { container } = render(
      <AppRenderer
        document={doc}
        mode="public"
        previewWidth={1280}
        recordsByNode={{ [recordsNode.id]: [{ id: 'r1', data: { rahasia: 'DATA-BOCOR' } }] }}
        countsByCollection={{ rahasia: 99 }}
      />,
    );
    expect(container.textContent).not.toContain('DATA-BOCOR');
    expect(container.textContent).not.toContain('99');
    expect(container.querySelector(`[data-node-id="${recordsNode.id}"]`)).toBeNull();
    expect(container.querySelector(`[data-node-id="${statNode.id}"]`)).toBeNull();

    // Preview mode renders records nodes even for non-public collections via samples.
    const { container: previewContainer } = render(
      <AppRenderer document={doc} mode="preview" previewWidth={1280} />,
    );
    expect(previewContainer.querySelector(`[data-node-id="${recordsNode.id}"]`)).not.toBeNull();
  });

  it('filters public records rows to limit and formats stat count in Indonesian thousands separators', () => {
    const recordsNode = createNode('records', {
      props: {
        collectionKey: 'pesanan',
        columns: ['nama'],
        limit: 2,
        emptyText: 'Kosong',
        layout: 'table',
        title: 'Daftar nama',
      },
    });
    const statNode = createNode('stat', {
      props: { source: 'collectionCount', collectionKey: 'pesanan', label: 'Jumlah pesanan' },
    });
    const doc = baseDocument([recordsNode, statNode]);
    const { container } = render(
      <AppRenderer
        document={doc}
        mode="public"
        previewWidth={1280}
        recordsByNode={{
          [recordsNode.id]: [
            { id: '1', data: { nama: 'Alpha' } },
            { id: '2', data: { nama: 'Beta' } },
            { id: '3', data: { nama: 'Gamma' } },
          ],
        }}
        countsByCollection={{ pesanan: 12500 }}
      />,
    );
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.textContent).toContain('Alpha');
    expect(table?.textContent).toContain('Beta');
    expect(table?.textContent).not.toContain('Gamma');
    expect(screen.getByText('12.500')).toBeInTheDocument();
  });

  it('uses mobile cards on previewWidth 390 and desktop table on previewWidth 1280 synchronously', () => {
    const recordsNode = createNode('records', {
      props: {
        collectionKey: 'pesanan',
        columns: ['nama'],
        limit: 5,
        emptyText: 'Kosong',
        layout: 'table',
      },
    });
    const doc = baseDocument([recordsNode]);
    const rows = [{ id: '1', data: { nama: 'Alpha' } }];

    const { container, rerender } = render(
      <AppRenderer
        document={doc}
        mode="public"
        previewWidth={390}
        recordsByNode={{ [recordsNode.id]: rows }}
      />,
    );
    expect(container.querySelector('table')).toBeNull();
    expect(container.textContent).toContain('Alpha');

    rerender(
      <AppRenderer
        document={doc}
        mode="public"
        previewWidth={1280}
        recordsByNode={{ [recordsNode.id]: rows }}
      />,
    );
    expect(container.querySelector('table')).not.toBeNull();
  });

  it('respects breakpoint hidden overrides and edit-mode data-node-hidden marker', () => {
    const hiddenNode: CanvasNode = {
      ...createNode('text', { props: { body: 'Disembunyikan desktop' } }),
      responsive: { desktop: { hidden: true } },
    };
    const editHidden: CanvasNode = {
      ...createNode('text', { props: { body: 'Node tersembunyi' } }),
      hidden: true,
    };
    const doc = baseDocument([hiddenNode, editHidden]);

    const { container, rerender } = render(
      <AppRenderer document={doc} mode="preview" previewWidth={390} />,
    );
    expect(container.textContent).toContain('Disembunyikan desktop');
    expect(container.textContent).not.toContain('Node tersembunyi');

    rerender(<AppRenderer document={doc} mode="preview" previewWidth={1280} />);
    expect(container.textContent).not.toContain('Disembunyikan desktop');

    rerender(<AppRenderer document={doc} mode="edit" previewWidth={1280} />);
    const hiddenRoot = container.querySelector(`[data-node-id="${editHidden.id}"]`);
    expect(hiddenRoot).not.toBeNull();
    expect(hiddenRoot).toHaveAttribute('data-node-hidden', 'true');
  });

  it('rejects malicious style payloads and unsafe URL schemes while keeping safe links well-formed', () => {
    const badStyle = createNode('text', {
      props: { body: 'Teks aman' },
      style: { backgroundColor: 'url(javascript:alert(1))', color: '#FF00AA' },
    });
    badStyle.style = {
      ...badStyle.style,
      backgroundColor: 'red;position:fixed',
    } as CanvasNode['style'];

    const jsLink = createNode('button', {
      props: { label: 'Jahat', action: { kind: 'url', url: 'javascript:alert(1)' } },
    });
    const httpLink = createNode('link', {
      props: { label: 'Http', target: { type: 'url', url: 'http://example.com' } },
    });
    const mailLink = createNode('link', {
      props: { label: 'Email kami', target: { type: 'url', url: 'mailto:halo@example.com' } },
    });
    const httpsLink = createNode('link', {
      props: { label: 'Situs', target: { type: 'url', url: 'https://example.com/page' } },
    });
    const telButton = createNode('button', {
      props: { label: 'Telepon', action: { kind: 'url', url: 'tel:+628123456789' } },
    });
    const doc = baseDocument([badStyle, jsLink, httpLink, mailLink, httpsLink, telButton]);
    const { container } = render(<AppRenderer document={doc} mode="public" previewWidth={1280} />);

    const textRoot = container.querySelector(`[data-node-id="${badStyle.id}"]`) as HTMLElement;
    expect(textRoot.getAttribute('style') ?? '').not.toContain('javascript');
    expect(textRoot.getAttribute('style') ?? '').not.toContain('position:fixed');
    expect(textRoot.getAttribute('style')).toContain('#FF00AA');

    expect(screen.queryByRole('link', { name: 'Jahat' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Http' })).toBeNull();
    expect(mailLink && screen.getByRole('link', { name: 'Email kami' })).not.toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Telepon' })).not.toHaveAttribute('target', '_blank');
    const ext = screen.getByRole('link', { name: 'Situs' });
    expect(ext).toHaveAttribute('target', '_blank');
    expect(ext).toHaveAttribute('rel', 'noopener noreferrer nofollow');
  });

  it('renders image presets, valid https urls, and blocks unsafe urls in public', () => {
    const presetImg = createNode('image', { props: { source: 'preset', preset: 'workflow', alt: 'Alur' } });
    const goodImg = createNode('image', { props: { source: 'url', url: 'https://cdn.example.com/a.png', alt: 'Foto' } });
    const badImg = createNode('image', { props: { source: 'url', url: 'http://insecure.example.com/a.png' } });
    const doc = baseDocument([presetImg, goodImg, badImg]);

    const { container } = render(<AppRenderer document={doc} mode="public" previewWidth={1280} />);
    expect(container.querySelector('img[src="/illustrations/workflow.svg"]')).not.toBeNull();
    expect(container.querySelector('img[src="https://cdn.example.com/a.png"]')).not.toBeNull();
    expect(container.querySelector('img[src^="http://"]')).toBeNull();
    expect(container.querySelector(`[data-node-id="${badImg.id}"]`)).toBeNull();
  });

  it('marks required fields accessibly and renders missing, mismatch, and outside-form states', () => {
    const bound = createFieldNodeFromField(TEXT_FIELD);
    const missing = createNode('fieldEmail', { props: { fieldKey: 'hilang' } });
    const mismatch = createNode('fieldEmail', { props: { fieldKey: 'nama' } });
    const formNode = createNode('form', {
      props: { collectionKey: 'pesanan', submitLabel: 'Kirim' },
      children: [bound, missing, mismatch],
    });
    const standalone = createFieldNodeFromField(EMAIL_FIELD);
    const doc = baseDocument([formNode, standalone]);

    const { unmount } = render(<AppRenderer document={doc} mode="preview" previewWidth={1280} />);
    const labelText = screen.getByText('Nama lengkap');
    expect(labelText.closest('label')).not.toBeNull();
    expect(labelText.parentElement?.querySelector('[aria-hidden="true"]')).toHaveTextContent('*');
    expect(screen.getByLabelText('Nama lengkap')).toHaveAttribute('required');
    expect(screen.getByText(copy.render.missingField)).toBeInTheDocument();
    expect(screen.getByText(copy.render.fieldTypeMismatch)).toBeInTheDocument();
    expect(screen.getByText(copy.render.outsideFormNotice)).toBeInTheDocument();
    unmount();

    render(<AppRenderer document={doc} mode="public" previewWidth={1280} />);
    expect(screen.queryByText(copy.render.missingField)).toBeNull();
    expect(screen.queryByText(copy.render.fieldTypeMismatch)).toBeNull();
    expect(screen.queryByText(copy.render.outsideFormNotice)).toBeNull();
  });

  it('validates preview form on submit, focuses first invalid, never steals focus while typing, and resets cleanly', async () => {
    const fieldNode = createFieldNodeFromField(TEXT_FIELD);
    const formNode = createNode('form', {
      props: {
        collectionKey: 'pesanan',
        submitLabel: 'Kirim formulir',
        successTitle: 'Terima kasih!',
        successText: 'Data tersimpan lokal.',
      },
      children: [fieldNode],
    });
    const doc = baseDocument([formNode]);
    const onSubmit = vi.fn();

    render(
      <AppRenderer
        document={doc}
        pageId={PAGE_HOME_ID}
        mode="preview"
        previewWidth={1280}
        form={{ mode: 'preview', onSubmit }}
      />,
    );

    const input = screen.getByLabelText('Nama lengkap');
    fireEvent.click(screen.getByRole('button', { name: 'Kirim formulir' }));
    expect(await screen.findByText(copy.validation.field.required)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await waitFor(() => expect(document.activeElement).toBe(input));
    input.focus();
    fireEvent.change(input, { target: { value: 'B' } });
    expect(document.activeElement).toBe(input);
    expect(screen.queryByText(copy.validation.field.required)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Kirim formulir' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      pageId: PAGE_HOME_ID,
      nodeId: formNode.id,
      collectionKey: 'pesanan',
      data: { nama: 'B' },
    });
    expect(await screen.findByText('Terima kasih!')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: copy.render.resetFormLabel }));
    expect(await screen.findByLabelText('Nama lengkap')).toHaveValue('');
  });

  it('supports preview page navigation via preview links and switches tabs with ARIA keyboard pattern', async () => {
    const tabs: CanvasNode = {
      ...createNode('tabs', {
        props: { tabs: [{ id: 't1', label: 'Tab Pertama' }, { id: 't2', label: 'Tab Kedua' }] },
      }),
      children: [
        { ...createNode('text', { props: { body: 'Panel satu' } }), slot: 't1' },
        { ...createNode('text', { props: { body: 'Panel dua' } }), slot: 't2' },
      ],
    };
    const navButton = createNode('button', {
      props: { label: 'Ke halaman dua', action: { kind: 'page', pageId: PAGE_TWO_ID } },
    });
    const doc = baseDocument([tabs, navButton]);

    const PreviewHarness = () => {
      const [pid, setPid] = useState(PAGE_HOME_ID);
      return (
        <AppRenderer
          document={doc}
          pageId={pid}
          mode="preview"
          previewWidth={1280}
          navigation={{ mode: 'preview', onNavigate: setPid }}
        />
      );
    };
    render(<PreviewHarness />);

    const tabButtons = screen.getAllByRole('tab');
    expect(tabButtons).toHaveLength(2);
    expect(tabButtons[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Panel satu')).toBeInTheDocument();
    expect(screen.queryByText('Panel dua')).toBeNull();

    fireEvent.keyDown(tabButtons[0]!, { key: 'ArrowRight' });
    expect(screen.getByText('Panel dua')).toBeInTheDocument();
    expect(screen.queryByText('Panel satu')).toBeNull();

    fireEvent.keyDown(screen.getAllByRole('tab')[1]!, { key: 'Home' });
    expect(screen.getByText('Panel satu')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Ke halaman dua' }));
    expect(await screen.findByText('Isi halaman kedua')).toBeInTheDocument();
  });

  it('filters records via search input and shows noResults for non-matching queries', () => {
    const records = createNode('records', {
      props: {
        collectionKey: 'pesanan',
        columns: ['nama'],
        limit: 10,
        showSearch: true,
        emptyText: 'Kosong',
      },
    });
    const doc = baseDocument([records]);
    const { container } = render(
      <AppRenderer
        document={doc}
        mode="public"
        previewWidth={1280}
        recordsByNode={{
          [records.id]: [
            { id: '1', data: { nama: 'Kopi Nusantara' } },
            { id: '2', data: { nama: 'Teh Melati' } },
          ],
        }}
      />,
    );
    const search = within(container).getByLabelText(copy.render.recordsSearchLabel);
    fireEvent.change(search, { target: { value: 'kopi' } });
    expect(screen.getByText('Kopi Nusantara')).toBeInTheDocument();
    expect(screen.queryByText('Teh Melati')).toBeNull();

    fireEvent.change(search, { target: { value: 'tidakada' } });
    expect(screen.getByText(copy.render.noResults)).toBeInTheDocument();
  });

  it('handles public form adapter with hidden inputs, honeypot, client validation and server action state', async () => {
    const fieldNode = createFieldNodeFromField(TEXT_FIELD);
    const formNode = createNode('form', {
      props: {
        collectionKey: 'pesanan',
        submitLabel: 'Kirim publik',
        successTitle: 'Sukses publik',
        successText: 'Kiriman diterima server.',
      },
      children: [fieldNode],
    });
    const doc = baseDocument([formNode]);
    const action = vi.fn(async (_state, formData: FormData) => {
      void formData;
      return { status: 'success' as const };
    });

    const { container } = render(
      <AppRenderer
        document={doc}
        mode="public"
        previewWidth={1280}
        navigation={{ mode: 'public', basePath: '/a/contoh' }}
        form={{ mode: 'public', slug: 'contoh', action }}
      />,
    );

    expect((container.querySelector('input[name="__app_slug"]') as HTMLInputElement).value).toBe('contoh');
    expect((container.querySelector('input[name="__page_id"]') as HTMLInputElement).value).toBe(PAGE_HOME_ID);
    expect((container.querySelector('input[name="__block_id"]') as HTMLInputElement).value).toBe(formNode.id);
    const honeypot = container.querySelector('input[name="website_url"]') as HTMLInputElement;
    expect(honeypot).toHaveAttribute('tabindex', '-1');

    // Client validation blocks server action when empty.
    fireEvent.click(screen.getByRole('button', { name: 'Kirim publik' }));
    expect(await screen.findByText(copy.validation.field.required)).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Nama lengkap'), { target: { value: 'Sinta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim publik' }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Sukses publik')).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Sukses publik'));
  });

  it('supports inline text editing callbacks in edit mode', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const heading = createNode('heading', { props: { text: 'Judul awal', level: 2 } });
    const doc = baseDocument([heading]);
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const onCancel = vi.fn();

    const { rerender } = render(
      <AppRenderer
        document={doc}
        mode="edit"
        previewWidth={1280}
        editingNodeId={heading.id}
        onInlineEditChange={onChange}
        onInlineEditCommit={onCommit}
        onInlineEditCancel={onCancel}
      />,
    );
    const textarea = screen.getByDisplayValue('Judul awal');
    fireEvent.change(textarea, { target: { value: 'Judul baru' } });
    expect(onChange).toHaveBeenCalledWith(heading.id, 'Judul baru');
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith(heading.id, 'Judul baru');

    rerender(
      <AppRenderer
        document={doc}
        mode="edit"
        previewWidth={1280}
        editingNodeId={heading.id}
        onInlineEditCancel={onCancel}
      />,
    );
    fireEvent.keyDown(screen.getByDisplayValue('Judul baru'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(errorSpy.mock.calls.flat().join(' ')).not.toContain('unique "key"');
    errorSpy.mockRestore();
  });

  it('renders FormFieldControl outside a form provider safely for edit and public modes', () => {
    const fieldNode = createFieldNodeFromField(TEXT_FIELD) as Extract<CanvasNode, { type: FormFieldNodeType }>;
    const { container: publicContainer } = render(
      <FormFieldControl node={fieldNode} mode="public" breakpoint="desktop" />,
    );
    expect(publicContainer.firstChild).toBeNull();

    const { container: editContainer } = render(
      <FormFieldControl node={fieldNode} mode="edit" breakpoint="desktop" />,
    );
    expect(editContainer.querySelector(`[data-node-id="${fieldNode.id}"]`)).not.toBeNull();
  });

  it('never renders nested <form> elements when a document contains a form inside a form', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const nestedForm = createNode('form', {
      props: { collectionKey: 'pesanan', submitLabel: 'Kirim dalam' },
      children: [createFieldNodeFromField(EMAIL_FIELD)],
    });
    const outerForm = createNode('form', {
      props: { collectionKey: 'pesanan', submitLabel: 'Kirim luar' },
      children: [createFieldNodeFromField(TEXT_FIELD), nestedForm],
    });
    const doc = baseDocument([outerForm]);

    const { container } = render(
      <AppRenderer document={doc} mode="edit" previewWidth={1280} />,
    );
    const outerEl = container.querySelector(`[data-node-id="${outerForm.id}"]`);
    const innerEl = container.querySelector(`[data-node-id="${nestedForm.id}"]`);
    expect(outerEl?.tagName).toBe('FORM');
    expect(innerEl?.tagName).toBe('DIV');
    expect(container.querySelectorAll('form form')).toHaveLength(0);
    expect(errorSpy.mock.calls.flat().join(' ')).not.toContain('cannot be a descendant of <form>');
    errorSpy.mockRestore();
  });
});
