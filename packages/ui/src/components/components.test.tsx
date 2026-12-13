// @vitest-environment jsdom
import { LIMITS } from '@tampak/core';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  Button,
  Checkbox,
  Dialog,
  Dropzone,
  EmptyState,
  Input,
  RoleBadge,
  SegmentedTabs,
  Select,
  Stepper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  ToastProvider,
  Toggle,
  useToast,
} from '../index';

beforeAll(() => {
  // jsdom lacks some APIs that Radix uses.
  const proto = window.HTMLElement.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(cleanup);

function DialogExample() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Hapus dashboard
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Hapus dashboard ini"
        description="Dashboard tidak bisa dikembalikan."
        actions={<Button onClick={() => setOpen(false)}>Batal</Button>}
      >
        <input aria-label="Ketik nama" />
      </Dialog>
    </>
  );
}

function ToggleExample() {
  const [on, setOn] = useState(false);
  return <Toggle label="Ringkasan laporan" checked={on} onCheckedChange={setOn} />;
}

function TabsExample() {
  const [value, setValue] = useState('template');
  return (
    <SegmentedTabs
      label="Cara membaca struktur data"
      value={value}
      onValueChange={setValue}
      items={[
        { value: 'template', label: 'Pakai template', badge: 'Disarankan' },
        { value: 'struktur', label: 'Struktur sendiri' },
      ]}
    />
  );
}

function Trigger({ tone }: { tone?: 'error' }) {
  const show = useToast();
  return (
    <button type="button" onClick={() => show({ title: 'Upload terputus', tone })}>
      Picu
    </button>
  );
}

function makeFile(name: string, size = 1000, type = 'application/octet-stream') {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
}

describe('Button', () => {
  it('loading: clicks are ignored so it cannot be pressed twice, and it is announced as busy', () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Simpan
      </Button>,
    );
    const button = screen.getByRole('button', { name: /Simpan/ });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Sedang memuat')).toBeTruthy();
  });

  it('loading does not submit the form twice', () => {
    const submit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={submit}>
        <Button type="submit" loading>
          Kirim
        </Button>
      </form>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Kirim/ }));
    expect(submit).not.toHaveBeenCalled();
  });

  it('normal: click works, and it can still be focused while loading', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Simpan</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <Button loading onClick={onClick}>
        Simpan
      </Button>,
    );
    const button = screen.getByRole('button', { name: /Simpan/ });
    button.focus();
    expect(document.activeElement).toBe(button);
  });

  it('asChild passes onClick and ref to the child element', () => {
    const record = vi.fn();
    const ref = { current: null as HTMLButtonElement | null };
    render(
      <Button asChild onClick={record} ref={ref}>
        <a href="#tujuan">Lihat dashboard</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Lihat dashboard' });
    fireEvent.click(link);
    expect(record).toHaveBeenCalledTimes(1);
    expect(ref.current).toBe(link);
    expect(link.className).toContain('rounded-pill');
  });

  it('asChild cannot be used with disabled or loading (checked by types)', () => {
    // @ts-expect-error disabled is not supported together with asChild
    <Button asChild disabled>
      <a href="#x">x</a>
    </Button>;
    // @ts-expect-error loading is not supported together with asChild
    <Button asChild loading>
      <a href="#x">x</a>
    </Button>;
  });

  it('disabled: cannot be clicked', () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Lanjut
      </Button>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('touch target at least 44 px in both sizes', () => {
    render(
      <>
        <Button>Besar</Button>
        <Button size="sm">Kecil</Button>
      </>,
    );
    expect(screen.getByText('Besar').className).toContain('min-h-12');
    expect(screen.getByText('Kecil').className).toContain('min-h-11');
  });
});

describe('Dropzone', () => {
  function setup() {
    const onFile = vi.fn();
    const onReject = vi.fn();
    render(<Dropzone onFile={onFile} onReject={onReject} />);
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    return { onFile, onReject, input };
  }

  it('title is bold, not weight 400 from the font size', () => {
    setup();
    expect(screen.getByText(/Seret file ke sini/).className).toContain('font-bold');
  });

  it('accepts xlsx, xls, and csv', () => {
    const { onFile, onReject, input } = setup();
    for (const name of ['a.xlsx', 'b.XLS', 'c.csv']) {
      fireEvent.change(input, { target: { files: [makeFile(name)] } });
    }
    expect(onFile).toHaveBeenCalledTimes(3);
    expect(onReject).not.toHaveBeenCalled();
  });

  it('rejects the wrong file type and says what to do', () => {
    const { onFile, onReject, input } = setup();
    fireEvent.change(input, { target: { files: [makeFile('foto.png')] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(onReject).toHaveBeenCalledWith('type', expect.any(File));
    const message = screen.getByRole('alert').textContent ?? '';
    expect(message).toContain('.xlsx, .xls, atau .csv');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  });

  it('rejects a file that is too large', () => {
    const { onFile, onReject, input } = setup();
    fireEvent.change(input, { target: { files: [makeFile('besar.xlsx', LIMITS.fileSize + 1)] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(onReject).toHaveBeenCalledWith('size', expect.any(File));
    expect(screen.getByRole('alert').textContent).toContain('10 MB');
  });

  it('rejects a dropped file with the wrong type, accepts the correct one', () => {
    const { onFile, onReject } = setup();
    const zone = document.querySelector('label') as HTMLElement;
    fireEvent.drop(zone, { dataTransfer: { files: [makeFile('catatan.pdf')] } });
    expect(onReject).toHaveBeenCalledWith('type', expect.any(File));
    fireEvent.drop(zone, { dataTransfer: { files: [makeFile('laporan.xlsx')] } });
    expect(onFile).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('rejects more than one file', () => {
    const { onFile, onReject, input } = setup();
    fireEvent.change(input, { target: { files: [makeFile('a.xlsx'), makeFile('b.xlsx')] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(onReject).toHaveBeenCalledWith('count', expect.any(File));
  });

  it('works with the keyboard: the file input can be focused and has a label', () => {
    const { input } = setup();
    input.focus();
    expect(document.activeElement).toBe(input);
    expect(input.tabIndex).toBeGreaterThanOrEqual(0);
    expect(screen.getByLabelText(/Seret file ke sini/)).toBe(input);
  });

  it('disabled does not accept dropped files', () => {
    const onFile = vi.fn();
    render(<Dropzone disabled onFile={onFile} />);
    fireEvent.drop(document.querySelector('label') as HTMLElement, {
      dataTransfer: { files: [makeFile('a.xlsx')] },
    });
    expect(onFile).not.toHaveBeenCalled();
  });
});

describe('Dialog', () => {
  it('moves focus inside, closes with Esc, and returns focus', async () => {
    render(<DialogExample />);
    const opener = screen.getByRole('button', { name: 'Hapus dashboard' });
    opener.focus();
    fireEvent.click(opener);

    const dialog = await screen.findByRole('dialog', { name: 'Hapus dashboard ini' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('the Close button has a name and closes the dialog', async () => {
    render(<DialogExample />);
    fireEvent.click(screen.getByRole('button', { name: 'Hapus dashboard' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('Select', () => {
  it('linked to its label, can be opened with the keyboard and then picked', async () => {
    const change = vi.fn();
    render(
      <Select
        label="Kolom template"
        options={[
          { value: 'date', label: 'Tanggal' },
          { value: 'product', label: 'Produk' },
        ]}
        onValueChange={change}
      />,
    );
    const trigger = screen.getByLabelText('Kolom template');
    expect(trigger.getAttribute('role')).toBe('combobox');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'Enter' });
    const option = await screen.findByRole('option', { name: 'Produk' });
    fireEvent.pointerUp(option);
    fireEvent.click(option);
    await waitFor(() => expect(change).toHaveBeenCalledWith('product'));
  });

  it('error is read through aria-describedby and aria-invalid', () => {
    render(<Select label="Penyedia" options={[]} error="Pilih penyedia dulu." />);
    const trigger = screen.getByLabelText('Penyedia');
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
    const id = trigger.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(id)?.textContent).toBe('Pilih penyedia dulu.');
  });
});

describe('Input', () => {
  it('has a label, and the error shows as text, not only color', () => {
    render(
      <Input label="API key" error="Format key belum dikenali. Pilih penyedia secara manual." />,
    );
    const input = screen.getByLabelText('API key');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const id = input.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(id)?.textContent).toContain('Format key belum dikenali');
  });

  it('hidden label is still read by screen readers', () => {
    render(<Input label="Cari sheet" hideLabel />);
    expect(screen.getByLabelText('Cari sheet')).toBeTruthy();
  });
});

describe('Checkbox and Toggle', () => {
  it('Checkbox changes when the label is clicked and sends a boolean', () => {
    const change = vi.fn();
    render(<Checkbox label="Ingat pencocokan ini" onCheckedChange={change} />);
    fireEvent.click(screen.getByText('Ingat pencocokan ini'));
    expect(change).toHaveBeenCalledWith(true);
    expect(screen.getByRole('checkbox', { name: 'Ingat pencocokan ini' })).toBeTruthy();
  });

  it('Toggle has the switch role, a label, and an aria-checked state', () => {
    render(<ToggleExample />);
    const toggle = screen.getByRole('switch', { name: 'Ringkasan laporan' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });

  it('disabled cannot be changed', () => {
    const change = vi.fn();
    render(<Toggle label="Tanya data" disabled onCheckedChange={change} />);
    fireEvent.click(screen.getByRole('switch'));
    expect(change).not.toHaveBeenCalled();
  });
});

describe('SegmentedTabs', () => {
  it('selects a tab by click and marks the selected tab', () => {
    render(<TabsExample />);
    expect(screen.getByRole('tablist', { name: 'Cara membaca struktur data' })).toBeTruthy();
    const second = screen.getByRole('tab', { name: 'Struktur sendiri' });
    expect(second.getAttribute('aria-selected')).toBe('false');
    fireEvent.mouseDown(second);
    fireEvent.click(second);
    fireEvent.focus(second);
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /Pakai template/ }).getAttribute('aria-selected')).toBe(
      'false',
    );
  });
});

describe('Stepper', () => {
  it('marks the current and done steps with text, not only color', () => {
    render(<Stepper steps={['Upload', 'Cek data', 'Dashboard']} current={1} />);
    const list = screen.getByRole('list', { name: 'Langkah' });
    const item = list.querySelectorAll('[aria-current="step"]');
    expect(item).toHaveLength(1);
    expect(item[0]?.textContent).toContain('Cek data');
    expect(list.textContent).toContain('Upload, selesai');
    expect(list.textContent).toContain('Dashboard, belum');
  });
});

describe('RoleBadge', () => {
  it('every role from the contract has a name that screen readers read', () => {
    for (const [role, name] of [
      ['time', 'Peran Waktu'],
      ['category', 'Peran Kategori'],
      ['value', 'Peran Nilai'],
      ['key', 'Peran Kunci'],
      ['ignore', 'Peran Abaikan'],
    ] as const) {
      const { unmount } = render(<RoleBadge columnRole={role} />);
      expect(screen.getByText(name)).toBeTruthy();
      unmount();
    }
  });

  it('showName shows the role text', () => {
    render(<RoleBadge columnRole="value" showName />);
    expect(screen.getByText('Nilai')).toBeTruthy();
  });
});

describe('Table', () => {
  it('wrapper can be focused and named so it can be scrolled with the keyboard', () => {
    render(
      <Table label="Pencocokan kolom" minWidth={820}>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Kolom di Excel</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow attention>
            <TableCell>Tgl</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const wrapper = screen.getByRole('region', { name: 'Pencocokan kolom' });
    expect(wrapper.tabIndex).toBe(0);
    expect(wrapper.className).toContain('overflow-x-auto');
    expect(screen.getByRole('columnheader', { name: 'Kolom di Excel' }).getAttribute('scope')).toBe(
      'col',
    );
    expect(screen.getByRole('table').style.minWidth).toBe('820px');
  });
});

describe('EmptyState', () => {
  it('shows the title, explanation, and one button', () => {
    render(
      <EmptyState
        icon={<span />}
        title="Belum ada dashboard"
        description="Upload file Excel untuk membuat yang pertama."
        actions={<Button>Upload file Excel</Button>}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Belum ada dashboard' })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});

describe('Toast', () => {
  it('shows a notification and it can be closed', async () => {
    render(
      <ToastProvider>
        <Trigger tone="error" />
      </ToastProvider>,
    );
    await act(async () => {
      fireEvent.click(screen.getByText('Picu'));
    });
    expect(await screen.findByText('Upload terputus')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup pemberitahuan' }));
    await waitFor(() => expect(screen.queryByText('Upload terputus')).toBeNull());
  });

  it('useToast outside ToastProvider throws a clear error', () => {
    const silent = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Trigger />)).toThrow('ToastProvider');
    silent.mockRestore();
  });
});
