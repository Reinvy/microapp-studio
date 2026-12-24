import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button, IconButton } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Checkbox } from '@/components/ui/Checkbox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog.client';
import { Dialog } from '@/components/ui/Dialog.client';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Link } from '@/components/ui/Link';
import { SegmentedControl } from '@/components/ui/SegmentedControl.client';
import { Tabs } from '@/components/ui/Tabs.client';
import { ArrowRightIcon } from '@/components/ui/icons';
import { copy } from '@/lib/copy';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Field v2 accessibility', () => {
  it('merges child aria-describedby and aria-invalid instead of overwriting them', () => {
    render(
      <div>
        <p id="external-hint">Hint eksternal</p>
        <Field id="nama" label="Nama" help="Nama lengkap" error="Wajib diisi.">
          <Input name="nama" aria-describedby="external-hint" aria-invalid="spelling" />
        </Field>
        <Field id="email" label="Email">
          <Input name="email" aria-describedby="external-hint" aria-invalid="true" />
        </Field>
      </div>,
    );

    const nama = screen.getByRole('textbox', { name: /Nama/ });
    const describedBy = (nama.getAttribute('aria-describedby') ?? '').split(/\s+/);
    expect(describedBy).toContain('external-hint');
    expect(describedBy).toContain('nama-help');
    expect(describedBy).toContain('nama-error');
    expect(nama).toHaveAttribute('aria-invalid', 'true');

    const email = screen.getByRole('textbox', { name: /Email/ });
    expect(email.getAttribute('aria-describedby')?.split(/\s+/)).toEqual(['external-hint']);
    expect(email).toHaveAttribute('aria-invalid', 'true');
  });

  it('renders a visible aria-hidden required marker while keeping native required on the control', () => {
    const { container } = render(
      <Field id="kota" label="Kota" required>
        <Input name="kota" />
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: 'Kota' });
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleName('Kota');
    const mark = container.querySelector('[aria-hidden="true"]');
    expect(mark).not.toBeNull();
    expect(mark?.textContent).toBe('*');
  });

  it('supports horizontal orientation for checkbox rows with working label click', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Field id="setuju" label="Setuju aturan" orientation="horizontal">
        <Checkbox name="setuju" />
      </Field>,
    );
    expect(container.firstElementChild).toHaveAttribute('data-orientation', 'horizontal');
    const checkbox = screen.getByRole('checkbox', { name: 'Setuju aturan' });
    await user.click(screen.getByText('Setuju aturan'));
    expect(checkbox).toBeChecked();
  });
});

describe('Button and IconButton v2', () => {
  it('supports size variants and loadingLabel while keeping default loading content', () => {
    const { rerender } = render(
      <Button size="sm" loading>
        Simpan
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Simpan' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('data-loading', 'true');

    rerender(
      <Button variant="destructive" size="lg" loading loadingLabel={copy.common.saving}>
        Hapus
      </Button>,
    );
    expect(screen.getByRole('button', { name: copy.common.saving })).toBeDisabled();
  });

  it('renders IconButton loading state with accessible label and disabled interaction', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <IconButton label="Tambah item" loading onClick={onClick}>
        <ArrowRightIcon />
      </IconButton>,
    );
    const button = screen.getByRole('button', { name: 'Tambah item' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await user.click(button).catch(() => undefined);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Callout and Link v2', () => {
  it('renders info and error tones with status labels and icon plus text', () => {
    render(
      <div>
        <Callout tone="info">Informasi tambahan.</Callout>
        <Callout tone="error" role="alert" title="Gagal menyimpan">
          Periksa jaringan Anda.
        </Callout>
      </div>,
    );
    const notes = screen.getAllByRole('note');
    expect(notes[0]).toHaveAttribute('data-tone', 'info');
    expect(notes[0]).toHaveTextContent(copy.render.calloutTones.info);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('data-tone', 'error');
    expect(alert).toHaveTextContent(copy.render.calloutTones.error);
    expect(alert).toHaveTextContent('Gagal menyimpan');
    expect(alert).toHaveTextContent('Periksa jaringan Anda.');
  });

  it('adds safe rel attributes to external https links', () => {
    render(<Link href="https://contoh.id/dok">Dokumen</Link>);
    expect(screen.getByRole('link', { name: 'Dokumen' })).toHaveAttribute(
      'rel',
      expect.stringContaining('noopener'),
    );
    expect(screen.getByRole('link', { name: 'Dokumen' }).getAttribute('rel')).toContain('noreferrer');
  });
});

describe('Tabs v2 controlled state and mounted panels', () => {
  it('supports controlled value/onValueChange and keeps every aria-controls panel mounted without dangling IDs', async () => {
    const user = userEvent.setup();

    function ControlledHarness() {
      const [value, setValue] = useState('satu');
      return (
        <Tabs
          label="Navigasi konten"
          value={value}
          onValueChange={setValue}
          tabs={[
            { id: 'satu', label: 'Satu', content: <input aria-label="Isian panel satu" /> },
            { id: 'dua', label: 'Dua', content: 'Konten dua' },
          ]}
        />
      );
    }

    const { container } = render(<ControlledHarness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);

    const panels = container.querySelectorAll('[role="tabpanel"]');
    expect(panels).toHaveLength(2);

    for (const tab of tabs) {
      const panelId = tab.getAttribute('aria-controls');
      expect(panelId).toBeTruthy();
      expect(document.getElementById(panelId ?? '')).not.toBeNull();
    }

    await user.type(screen.getByLabelText('Isian panel satu'), 'Tetap tersimpan');
    await user.click(tabs[1]!);

    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'false');
    expect(panels[0]).not.toBeVisible();
    expect(panels[1]).toBeVisible();

    await user.click(tabs[0]!);
    expect(screen.getByLabelText('Isian panel satu')).toHaveValue('Tetap tersimpan');
  });
});

describe('SegmentedControl and ConfirmDialog', () => {
  it('renders SegmentedControl as an accessible group with aria-pressed buttons', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label={copy.dashboard.filterLabel}
        defaultValue="all"
        onValueChange={onChange}
        options={[
          { value: 'all', label: copy.dashboard.filterAll },
          { value: 'draft', label: copy.dashboard.filterDraft },
        ]}
      />,
    );
    const group = screen.getByRole('group', { name: copy.dashboard.filterLabel });
    const buttons = within(group).getAllByRole('button');
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    await user.click(buttons[1]!);
    expect(onChange).toHaveBeenCalledWith('draft');
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders ConfirmDialog with alertdialog role, labelled title and description, and confirm action', async () => {
    vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();

    render(
      <ConfirmDialog
        open
        destructive
        title="Hapus aplikasi?"
        description="Tindakan ini permanen."
        confirmLabel="Hapus sekarang"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole('alertdialog', { name: 'Hapus aplikasi?' });
    const descriptionId = dialog.getAttribute('aria-describedby');
    expect(descriptionId).toBeTruthy();
    expect(document.getElementById(descriptionId ?? '')).toHaveTextContent('Tindakan ini permanen.');

    await user.click(within(dialog).getByRole('button', { name: 'Hapus sekarang' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.click(within(dialog).getByRole('button', { name: copy.common.cancel }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('omits aria-describedby when Dialog has no description and syncs native close', () => {
    vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="Tanpa deskripsi">
        Isi singkat
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Tanpa deskripsi' });
    expect(dialog).not.toHaveAttribute('aria-describedby');
    fireEvent(dialog, new Event('close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
