import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/ui/AppShell.client';
import { Badge } from '@/components/ui/Badge';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { Button, IconButton } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog.client';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Field } from '@/components/ui/Field';
import { ArrowRightIcon, CheckCircleIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Link } from '@/components/ui/Link';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet.client';
import { Skeleton } from '@/components/ui/Skeleton';
import { Table } from '@/components/ui/Table';
import { Tabs } from '@/components/ui/Tabs.client';
import { Textarea } from '@/components/ui/Textarea';
import { ToastProvider, useToast } from '@/components/ui/Toast.client';
import { PublicFooter } from '@/components/public/PublicFooter';
import { PublicHeader } from '@/components/public/PublicHeader';
import { copy } from '@/lib/copy';
// copy remains the single UI string source for primitive labels.

afterEach(() => {
  vi.restoreAllMocks();
});

describe('form and action primitives', () => {
  it('renders Button variants with disabled and loading states', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Button variant="primary" onClick={onClick}>
        Simpan
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Simpan' });
    expect(button).toHaveAttribute('type', 'button');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button variant="destructive" disabled>
        Hapus
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Hapus' })).toBeDisabled();

    rerender(
      <Button variant="secondary" loading fullWidth>
        Simpan
      </Button>,
    );
    const loading = screen.getByRole('button', { name: 'Simpan' });
    expect(loading).toBeDisabled();
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading).toHaveAttribute('data-loading', 'true');
  });

  it('renders IconButton with accessible label and click', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <IconButton label="Tambah" onClick={onClick}>
        <ArrowRightIcon />
      </IconButton>,
    );
    const button = screen.getByRole('button', { name: 'Tambah' });
    expect(button).toHaveAttribute('title', 'Tambah');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('wires Field label, help, error, required, and aria attributes to the control', () => {
    render(
      <Field id="nama" label="Nama" help="Nama lengkap" error="Wajib diisi." required>
        <Input name="nama" />
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: /Nama/ });
    expect(input).toHaveAttribute('id', 'nama');
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(describedBy).toContain('nama-help');
    expect(describedBy).toContain('nama-error');
    expect(document.getElementById('nama-help')).toHaveTextContent('Nama lengkap');
    expect(document.getElementById('nama-error')).toHaveTextContent('Wajib diisi.');
  });

  it('supports Textarea, native Select, and Checkbox controls', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Field id="catatan" label="Catatan">
          <Textarea name="catatan" />
        </Field>
        <Field id="pilihan" label="Pilihan">
          <Select name="pilihan" defaultValue="b">
            <option value="a">A</option>
            <option value="b">B</option>
          </Select>
        </Field>
        <Field id="setuju" label="Setuju">
          <Checkbox name="setuju" />
        </Field>
      </div>,
    );
    const textarea = screen.getByRole('textbox', { name: 'Catatan' });
    expect(textarea.tagName).toBe('TEXTAREA');
    await user.type(textarea, 'Isi catatan');
    expect(textarea).toHaveValue('Isi catatan');

    const select = screen.getByRole('combobox', { name: 'Pilihan' });
    expect(select.tagName).toBe('SELECT');
    await user.selectOptions(select, 'a');
    expect(select).toHaveValue('a');

    const checkbox = screen.getByRole('checkbox', { name: 'Setuju' });
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  it('renders Link with href and variant class', () => {
    render(
      <Link href="/templates" variant="cta">
        Template
      </Link>,
    );
    const link = screen.getByRole('link', { name: 'Template' });
    expect(link).toHaveAttribute('href', '/templates');
    expect(link.className).toContain('link_cta');
  });
});

describe('display primitives', () => {
  it('renders Breadcrumb semantics and current page', () => {
    render(
      <Breadcrumb
        items={[
          { label: 'Studio', href: '/studio' },
          { label: 'Aplikasi' },
        ]}
      />,
    );
    const nav = screen.getByRole('navigation', { name: copy.primitives.breadcrumbLabel });
    expect(within(nav).getByRole('link', { name: 'Studio' })).toHaveAttribute('href', '/studio');
    expect(within(nav).getByText('Aplikasi')).toHaveAttribute('aria-current', 'page');
  });

  it('renders Badge with text and decorative dot', () => {
    const { container } = render(<Badge tone="published">Terbit</Badge>);
    expect(screen.getByText('Terbit')).toBeInTheDocument();
    expect(container.querySelector('[data-tone="published"]')).not.toBeNull();
    expect(container.querySelector('[data-tone="published"] span[aria-hidden="true"]')).not.toBeNull();
  });

  it('renders Callout with role note, tone label, title, and body', () => {
    render(
      <Callout tone="success" title="Tersimpan">
        Perubahan sudah tersimpan.
      </Callout>,
    );
    const note = screen.getByRole('note');
    expect(note).toHaveAttribute('data-tone', 'success');
    expect(note).toHaveTextContent(copy.renderer.calloutLabels.success);
    expect(note).toHaveTextContent('Tersimpan');
    expect(note).toHaveTextContent('Perubahan sudah tersimpan.');
  });

  it('renders Table with an accessible label', () => {
    render(
      <Table label="Daftar rekaman">
        <thead>
          <tr>
            <th scope="col">Nama</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Dewi</td>
          </tr>
        </tbody>
      </Table>,
    );
    const table = screen.getByRole('table', { name: 'Daftar rekaman' });
    expect(within(table).getByRole('columnheader', { name: 'Nama' })).toBeInTheDocument();
    expect(within(table).getByText('Dewi')).toBeInTheDocument();
  });

  it('renders Skeleton with status label and decorative bar', () => {
    const { container } = render(<Skeleton />);
    expect(screen.getByRole('status', { name: copy.primitives.skeletonLabel })).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('renders EmptyState and ErrorState with actions', () => {
    render(
      <EmptyState
        title="Belum ada aplikasi"
        description="Buat aplikasi pertama Anda."
        action={<Button>Buat aplikasi</Button>}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Belum ada aplikasi' })).toBeInTheDocument();
    expect(screen.getByText('Buat aplikasi pertama Anda.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buat aplikasi' })).toBeInTheDocument();
  });

  it('renders ErrorState with alert role and error id', () => {
    render(
      <ErrorState
        title="Terjadi kesalahan"
        description="Coba muat ulang."
        errorId="ERR-123"
        action={<Button>Coba lagi</Button>}
      />,
    );
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('heading', { name: 'Terjadi kesalahan' })).toBeInTheDocument();
    expect(alert).toHaveTextContent('ERR-123');
    expect(within(alert).getByRole('button', { name: 'Coba lagi' })).toBeInTheDocument();
  });

  it('renders Pagination links or disabled states', () => {
    const { rerender } = render(
      <Pagination page={2} totalPages={4} previousHref="/data?page=1" nextHref="/data?page=3" />,
    );
    expect(screen.getByRole('navigation', { name: copy.primitives.paginationLabel })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.primitives.previousPage })).toHaveAttribute(
      'href',
      '/data?page=1',
    );
    expect(screen.getByRole('link', { name: copy.primitives.nextPage })).toHaveAttribute(
      'href',
      '/data?page=3',
    );
    expect(screen.getByText('Halaman 2 dari 4')).toBeInTheDocument();

    rerender(<Pagination page={1} totalPages={1} previousHref={null} nextHref={null} />);
    expect(screen.queryByRole('link', { name: copy.primitives.previousPage })).toBeNull();
    expect(screen.getByText(copy.primitives.previousPage)).toBeInTheDocument();
  });

  it('renders vector icons at 20px with decorative aria-hidden defaults', () => {
    const { container } = render(<CheckCircleIcon />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
    expect(svg).toHaveAttribute('width', '20');
    expect(svg).toHaveAttribute('height', '20');
    expect(svg).toHaveAttribute('stroke-width', '1.75');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('interactive overlays and navigation', () => {
  it('opens native Dialog with showModal and closes via button and cancel', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Dialog open onClose={onClose} title="Judul Dialog" description="Deskripsi" footer={<Button>OK</Button>}>
        Isi dialog
      </Dialog>,
    );
    expect(showModal).toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Judul Dialog' });
    expect(dialog).toHaveTextContent('Isi dialog');
    expect(dialog).toHaveTextContent('Deskripsi');
    await user.click(screen.getByRole('button', { name: copy.primitives.dialogClose }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent(dialog, new Event('cancel', { bubbles: true, cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('opens native Sheet with side placement and closes', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Sheet open onClose={onClose} title="Panel" side="bottom">
        Isi panel
      </Sheet>,
    );
    expect(showModal).toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Panel' });
    expect(dialog).toHaveAttribute('data-side', 'bottom');
    expect(dialog).toHaveTextContent('Isi panel');
    await user.click(screen.getByRole('button', { name: copy.primitives.sheetClose }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches Tabs by click and keyboard', async () => {
    const user = userEvent.setup();
    render(
      <Tabs
        label="Tab koleksi"
        tabs={[
          { id: 'satu', label: 'Satu', content: 'Isi satu' },
          { id: 'dua', label: 'Dua', content: 'Isi dua' },
          { id: 'tiga', label: 'Tiga', content: 'Isi tiga' },
        ]}
      />,
    );
    expect(screen.getByRole('tablist', { name: 'Tab koleksi' })).toBeInTheDocument();
    const first = screen.getByRole('tab', { name: 'Satu' });
    const second = screen.getByRole('tab', { name: 'Dua' });
    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Isi satu')).toBeInTheDocument();

    await user.click(second);
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Isi dua')).toBeVisible();
    expect(screen.getByText('Isi satu')).not.toBeVisible();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Tiga' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Tiga' })).toHaveFocus();
    expect(screen.getByText('Isi tiga')).toBeVisible();

    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Satu' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Isi satu')).toBeVisible();
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Tiga' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Isi tiga')).toBeVisible();
  });

  it('shows Toast messages inside a single live region', async () => {
    const user = userEvent.setup();
    function ToastHarness() {
      const { showToast } = useToast();
      return (
        <button type="button" onClick={() => showToast('Tersimpan di server', 'success')}>
          Tampilkan
        </button>
      );
    }
    const { container } = render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );
    expect(container.querySelectorAll('[aria-live]')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Tampilkan' }));
    expect(screen.getByText('Tersimpan di server')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.primitives.closeNotification }));
    expect(screen.queryByText('Tersimpan di server')).toBeNull();
  });

  it('renders AppShell sidebar, topbar, and mobile drawer button', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const user = userEvent.setup();
    render(
      <AppShell sidebar={<nav>Navigasi samping</nav>} drawerTitle="Menu Studio" topbar={<span>Atas</span>}>
        Konten utama
      </AppShell>,
    );
    expect(screen.getAllByText('Navigasi samping').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Atas')).toBeInTheDocument();
    expect(screen.getByText('Konten utama')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.primitives.menuOpen }));
    expect(showModal).toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Menu Studio' })).toBeInTheDocument();
  });

  it('renders PublicHeader links and authenticated state', () => {
    const { rerender } = render(<PublicHeader />);
    expect(screen.getByRole('link', { name: copy.brand.name })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: copy.navigation.templates })).toHaveAttribute(
      'href',
      '/templates',
    );
    expect(screen.getByRole('link', { name: copy.navigation.login })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: copy.navigation.startCreating })).toHaveAttribute(
      'href',
      '/studio/new',
    );

    rerender(<PublicHeader authenticated />);
    expect(screen.getByRole('link', { name: copy.navigation.studio })).toHaveAttribute('href', '/studio');
    expect(screen.queryByRole('link', { name: copy.navigation.login })).toBeNull();
  });

  it('renders PublicFooter links, attribution, and current year', () => {
    render(<PublicFooter />);
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: copy.navigation.templates })).toHaveAttribute(
      'href',
      '/templates',
    );
    expect(within(footer).getByRole('link', { name: copy.footer.privacy })).toHaveAttribute(
      'href',
      '/privacy',
    );
    expect(within(footer).getByRole('link', { name: copy.footer.terms })).toHaveAttribute(
      'href',
      '/terms',
    );
    expect(within(footer).getByRole('link', { name: copy.footer.attribution })).toHaveAttribute(
      'href',
      '/',
    );
    expect(footer).toHaveTextContent(String(new Date().getUTCFullYear()));
  });
});
