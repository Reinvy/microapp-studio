import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppRenderer } from '@/components/app-renderer/AppRenderer';
import { validateDocument, type AppDocumentV1 } from '@/modules/apps/document';
import { getTemplate } from '@/modules/templates/catalog';

describe('semantic renderer compatibility & adapters', () => {
  it('migrates and renders legacy V1 published templates in public mode with one H1 and preserved theme', () => {
    const template = getTemplate('intake-klien');
    expect(template).toBeDefined();
    if (!template) return;

    const migrated = validateDocument(structuredClone(template.document) as AppDocumentV1);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;

    const { container } = render(
      <AppRenderer
        document={migrated.document}
        mode="public"
        navigation={{ mode: 'public', basePath: '/a/intake-contoh' }}
        form={{
          mode: 'public',
          slug: 'intake-contoh',
          action: async () => ({ status: 'idle' }),
        }}
      />,
    );

    expect(container.querySelector('[data-theme="paper"]')).not.toBeNull();
    const h1s = container.querySelectorAll('h1');
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe(template.document.pages[0]?.title);
    expect(screen.getByLabelText(/Nama lengkap/)).toBeInTheDocument();
    expect(screen.getAllByRole('button').some((b) => b.getAttribute('type') === 'submit')).toBe(true);
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('resolves home page by path === "" regardless of V2 page array order after reorder', () => {
    const template = getTemplate('intake-klien');
    if (!template) throw new Error('missing intake template');
    const parsedV2 = validateDocument(structuredClone(template.document));
    if (!parsedV2.ok) throw new Error('template migration failed');
    const doc = parsedV2.document;
    const home = doc.pages.find((p) => p.path === '')!;
    const reordered = {
      ...doc,
      pages: [...doc.pages.filter((p) => p.path !== ''), home],
    };
    const parsed = validateDocument(reordered);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { container } = render(
      <AppRenderer document={parsed.document} mode="public" form={{ mode: 'preview' }} />,
    );
    const h1 = container.querySelector('h1');
    expect(h1?.textContent).toBe(home.title);
  });

  it('renders preview links via onNavigate callback instead of browser navigation', async () => {
    const template = getTemplate('intake-klien');
    if (!template) throw new Error('missing intake template');
    const parsed = validateDocument(structuredClone(template.document));
    if (!parsed.ok) throw new Error('template migration failed');
    const doc = parsed.document;
    const targetPage = doc.pages.find((p) => p.path !== '')!;

    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(
      <AppRenderer
        document={doc}
        mode="preview"
        navigation={{ mode: 'preview', onNavigate }}
        form={{ mode: 'preview' }}
      />,
    );

    const link = screen.getByRole('link', { name: /Apa yang terjadi setelah ini/ });
    await user.click(link);
    expect(onNavigate).toHaveBeenCalledWith(targetPage.id);
  });

  it('passes validated submission payload to the preview form adapter without network', async () => {
    const template = getTemplate('intake-klien');
    if (!template) throw new Error('missing intake template');
    const parsed = validateDocument(structuredClone(template.document));
    if (!parsed.ok) throw new Error('template migration failed');
    const doc = parsed.document;

    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <AppRenderer document={doc} mode="preview" form={{ mode: 'preview', onSubmit }} />,
    );

    await user.type(screen.getByLabelText(/Nama lengkap/), 'Budi Uji');
    await user.type(screen.getByLabelText(/Email/), 'budi@contoh.id');
    const serviceSelect = screen.getAllByRole('combobox').find((el) => {
      const name = el.getAttribute('name') ?? '';
      return name.includes('jenis_layanan') || name.includes('layanan');
    });
    if (serviceSelect) {
      await user.selectOptions(serviceSelect, 'Situs web');
    }

    const submitBtn = screen.getAllByRole('button').find((b) => b.getAttribute('type') === 'submit')!;
    await user.click(submitBtn);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]?.[0].data).toMatchObject({
      nama: 'Budi Uji',
      email: 'budi@contoh.id',
    });
  });
});
