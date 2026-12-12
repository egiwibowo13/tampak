// @vitest-environment jsdom
import { BATAS } from '@tampak/core';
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
  // jsdom belum punya beberapa API yang dipakai Radix.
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

function DialogContoh() {
  const [buka, setBuka] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setBuka(true)}>
        Hapus dashboard
      </button>
      <Dialog
        open={buka}
        onOpenChange={setBuka}
        judul="Hapus dashboard ini"
        deskripsi="Dashboard tidak bisa dikembalikan."
        aksi={<Button onClick={() => setBuka(false)}>Batal</Button>}
      >
        <input aria-label="Ketik nama" />
      </Dialog>
    </>
  );
}

function ToggleContoh() {
  const [on, setOn] = useState(false);
  return <Toggle label="Ringkasan laporan" checked={on} onCheckedChange={setOn} />;
}

function TabsContoh() {
  const [v, setV] = useState('template');
  return (
    <SegmentedTabs
      label="Cara membaca struktur data"
      value={v}
      onValueChange={setV}
      items={[
        { value: 'template', label: 'Pakai template', badge: 'Disarankan' },
        { value: 'struktur', label: 'Struktur sendiri' },
      ]}
    />
  );
}

function Pemicu({ nada }: { nada?: 'galat' }) {
  const tampilkan = useToast();
  return (
    <button type="button" onClick={() => tampilkan({ judul: 'Upload terputus', nada })}>
      Picu
    </button>
  );
}

function berkas(nama: string, ukuran = 1000, tipe = 'application/octet-stream') {
  const f = new File(['x'], nama, { type: tipe });
  Object.defineProperty(f, 'size', { value: ukuran });
  return f;
}

describe('Button', () => {
  it('memuat: klik diabaikan sehingga tidak bisa dua kali, dan diumumkan sibuk', () => {
    const klik = vi.fn();
    render(
      <Button memuat onClick={klik}>
        Simpan
      </Button>,
    );
    const tombol = screen.getByRole('button', { name: /Simpan/ });
    fireEvent.click(tombol);
    fireEvent.click(tombol);
    expect(klik).not.toHaveBeenCalled();
    expect(tombol.getAttribute('aria-busy')).toBe('true');
    expect(tombol.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Sedang memuat')).toBeTruthy();
  });

  it('memuat tidak mengirim form dua kali', () => {
    const kirim = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={kirim}>
        <Button type="submit" memuat>
          Kirim
        </Button>
      </form>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Kirim/ }));
    expect(kirim).not.toHaveBeenCalled();
  });

  it('normal: klik berjalan, dan tetap bisa difokus saat memuat', () => {
    const klik = vi.fn();
    const { rerender } = render(<Button onClick={klik}>Simpan</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(klik).toHaveBeenCalledTimes(1);
    rerender(
      <Button memuat onClick={klik}>
        Simpan
      </Button>,
    );
    const tombol = screen.getByRole('button', { name: /Simpan/ });
    tombol.focus();
    expect(document.activeElement).toBe(tombol);
  });

  it('asChild meneruskan onClick dan ref ke elemen anak', () => {
    const catat = vi.fn();
    const ref = { current: null as HTMLButtonElement | null };
    render(
      <Button asChild onClick={catat} ref={ref}>
        <a href="#tujuan">Lihat dashboard</a>
      </Button>,
    );
    const tautan = screen.getByRole('link', { name: 'Lihat dashboard' });
    fireEvent.click(tautan);
    expect(catat).toHaveBeenCalledTimes(1);
    expect(ref.current).toBe(tautan);
    expect(tautan.className).toContain('rounded-pill');
  });

  it('asChild tidak boleh dipakai bersama disabled atau memuat (dicek tipe)', () => {
    // @ts-expect-error disabled tidak didukung bersama asChild
    <Button asChild disabled>
      <a href="#x">x</a>
    </Button>;
    // @ts-expect-error memuat tidak didukung bersama asChild
    <Button asChild memuat>
      <a href="#x">x</a>
    </Button>;
  });

  it('nonaktif: tidak bisa diklik', () => {
    const klik = vi.fn();
    render(
      <Button disabled onClick={klik}>
        Lanjut
      </Button>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(klik).not.toHaveBeenCalled();
  });

  it('target sentuh minimal 44 px di kedua ukuran', () => {
    render(
      <>
        <Button>Besar</Button>
        <Button ukuran="sm">Kecil</Button>
      </>,
    );
    expect(screen.getByText('Besar').className).toContain('min-h-12');
    expect(screen.getByText('Kecil').className).toContain('min-h-11');
  });
});

describe('Dropzone', () => {
  function pasang() {
    const onFile = vi.fn();
    const onTolak = vi.fn();
    render(<Dropzone onFile={onFile} onTolak={onTolak} />);
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    return { onFile, onTolak, input };
  }

  it('judul tebal, bukan berat 400 dari ukuran huruf', () => {
    pasang();
    expect(screen.getByText(/Seret file ke sini/).className).toContain('font-bold');
  });

  it('menerima xlsx, xls, dan csv', () => {
    const { onFile, onTolak, input } = pasang();
    for (const nama of ['a.xlsx', 'b.XLS', 'c.csv']) {
      fireEvent.change(input, { target: { files: [berkas(nama)] } });
    }
    expect(onFile).toHaveBeenCalledTimes(3);
    expect(onTolak).not.toHaveBeenCalled();
  });

  it('menolak jenis file yang salah dan memberi tahu apa yang harus dilakukan', () => {
    const { onFile, onTolak, input } = pasang();
    fireEvent.change(input, { target: { files: [berkas('foto.png')] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(onTolak).toHaveBeenCalledWith('jenis', expect.any(File));
    const pesan = screen.getByRole('alert').textContent ?? '';
    expect(pesan).toContain('.xlsx, .xls, atau .csv');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  });

  it('menolak file yang terlalu besar', () => {
    const { onFile, onTolak, input } = pasang();
    fireEvent.change(input, { target: { files: [berkas('besar.xlsx', BATAS.ukuranFile + 1)] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(onTolak).toHaveBeenCalledWith('ukuran', expect.any(File));
    expect(screen.getByRole('alert').textContent).toContain('10 MB');
  });

  it('menolak file yang dilepas jika jenisnya salah, menerima yang benar', () => {
    const { onFile, onTolak } = pasang();
    const zona = document.querySelector('label') as HTMLElement;
    fireEvent.drop(zona, { dataTransfer: { files: [berkas('catatan.pdf')] } });
    expect(onTolak).toHaveBeenCalledWith('jenis', expect.any(File));
    fireEvent.drop(zona, { dataTransfer: { files: [berkas('laporan.xlsx')] } });
    expect(onFile).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('menolak lebih dari satu file', () => {
    const { onFile, onTolak, input } = pasang();
    fireEvent.change(input, { target: { files: [berkas('a.xlsx'), berkas('b.xlsx')] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(onTolak).toHaveBeenCalledWith('banyak', expect.any(File));
  });

  it('bisa dipakai dengan keyboard: input file bisa difokus dan punya label', () => {
    const { input } = pasang();
    input.focus();
    expect(document.activeElement).toBe(input);
    expect(input.tabIndex).toBeGreaterThanOrEqual(0);
    expect(screen.getByLabelText(/Seret file ke sini/)).toBe(input);
  });

  it('nonaktif tidak menerima file yang dilepas', () => {
    const onFile = vi.fn();
    render(<Dropzone nonaktif onFile={onFile} />);
    fireEvent.drop(document.querySelector('label') as HTMLElement, {
      dataTransfer: { files: [berkas('a.xlsx')] },
    });
    expect(onFile).not.toHaveBeenCalled();
  });
});

describe('Dialog', () => {
  it('memindahkan fokus ke dalam, menutup dengan Esc, dan mengembalikan fokus', async () => {
    render(<DialogContoh />);
    const pembuka = screen.getByRole('button', { name: 'Hapus dashboard' });
    pembuka.focus();
    fireEvent.click(pembuka);

    const dialog = await screen.findByRole('dialog', { name: 'Hapus dashboard ini' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(pembuka));
  });

  it('tombol Tutup punya nama dan menutup dialog', async () => {
    render(<DialogContoh />);
    fireEvent.click(screen.getByRole('button', { name: 'Hapus dashboard' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('Select', () => {
  it('terhubung ke label dan bisa dibuka dengan keyboard lalu dipilih', async () => {
    const ubah = vi.fn();
    render(
      <Select
        label="Kolom template"
        options={[
          { value: 'tanggal', label: 'Tanggal' },
          { value: 'produk', label: 'Produk' },
        ]}
        onValueChange={ubah}
      />,
    );
    const pemicu = screen.getByLabelText('Kolom template');
    expect(pemicu.getAttribute('role')).toBe('combobox');
    pemicu.focus();
    fireEvent.keyDown(pemicu, { key: 'Enter' });
    const pilihan = await screen.findByRole('option', { name: 'Produk' });
    fireEvent.pointerUp(pilihan);
    fireEvent.click(pilihan);
    await waitFor(() => expect(ubah).toHaveBeenCalledWith('produk'));
  });

  it('galat dibaca lewat aria-describedby dan aria-invalid', () => {
    render(<Select label="Penyedia" options={[]} galat="Pilih penyedia dulu." />);
    const pemicu = screen.getByLabelText('Penyedia');
    expect(pemicu.getAttribute('aria-invalid')).toBe('true');
    const id = pemicu.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(id)?.textContent).toBe('Pilih penyedia dulu.');
  });
});

describe('Input', () => {
  it('punya label, dan galat tampil sebagai teks bukan hanya warna', () => {
    render(
      <Input label="API key" galat="Format key belum dikenali. Pilih penyedia secara manual." />,
    );
    const input = screen.getByLabelText('API key');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const id = input.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(id)?.textContent).toContain('Format key belum dikenali');
  });

  it('label yang disembunyikan tetap terbaca pembaca layar', () => {
    render(<Input label="Cari sheet" sembunyikanLabel />);
    expect(screen.getByLabelText('Cari sheet')).toBeTruthy();
  });
});

describe('Checkbox dan Toggle', () => {
  it('Checkbox berubah lewat klik pada label dan mengirim boolean', () => {
    const ubah = vi.fn();
    render(<Checkbox label="Ingat pencocokan ini" onCheckedChange={ubah} />);
    fireEvent.click(screen.getByText('Ingat pencocokan ini'));
    expect(ubah).toHaveBeenCalledWith(true);
    expect(screen.getByRole('checkbox', { name: 'Ingat pencocokan ini' })).toBeTruthy();
  });

  it('Toggle punya peran switch, label, dan status aria-checked', () => {
    render(<ToggleContoh />);
    const sakelar = screen.getByRole('switch', { name: 'Ringkasan laporan' });
    expect(sakelar.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sakelar);
    expect(sakelar.getAttribute('aria-checked')).toBe('true');
  });

  it('nonaktif tidak bisa diubah', () => {
    const ubah = vi.fn();
    render(<Toggle label="Tanya data" disabled onCheckedChange={ubah} />);
    fireEvent.click(screen.getByRole('switch'));
    expect(ubah).not.toHaveBeenCalled();
  });
});

describe('SegmentedTabs', () => {
  it('memilih tab dengan klik dan menandai tab terpilih', () => {
    render(<TabsContoh />);
    expect(screen.getByRole('tablist', { name: 'Cara membaca struktur data' })).toBeTruthy();
    const kedua = screen.getByRole('tab', { name: 'Struktur sendiri' });
    expect(kedua.getAttribute('aria-selected')).toBe('false');
    fireEvent.mouseDown(kedua);
    fireEvent.click(kedua);
    fireEvent.focus(kedua);
    expect(kedua.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /Pakai template/ }).getAttribute('aria-selected')).toBe(
      'false',
    );
  });
});

describe('Stepper', () => {
  it('menandai langkah sekarang dan langkah selesai dengan teks, bukan hanya warna', () => {
    render(<Stepper langkah={['Upload', 'Cek data', 'Dashboard']} aktif={1} />);
    const daftar = screen.getByRole('list', { name: 'Langkah' });
    const item = daftar.querySelectorAll('[aria-current="step"]');
    expect(item).toHaveLength(1);
    expect(item[0]?.textContent).toContain('Cek data');
    expect(daftar.textContent).toContain('Upload, selesai');
    expect(daftar.textContent).toContain('Dashboard, belum');
  });
});

describe('RoleBadge', () => {
  it('setiap peran dari kontrak punya nama yang dibaca pembaca layar', () => {
    for (const [peran, nama] of [
      ['waktu', 'Peran Waktu'],
      ['kategori', 'Peran Kategori'],
      ['nilai', 'Peran Nilai'],
      ['kunci', 'Peran Kunci'],
      ['abaikan', 'Peran Abaikan'],
    ] as const) {
      const { unmount } = render(<RoleBadge peran={peran} />);
      expect(screen.getByText(nama)).toBeTruthy();
      unmount();
    }
  });

  it('tampilkanNama memperlihatkan teks peran', () => {
    render(<RoleBadge peran="nilai" tampilkanNama />);
    expect(screen.getByText('Nilai')).toBeTruthy();
  });
});

describe('Table', () => {
  it('wadah bisa difokus dan diberi nama supaya bisa digulir dengan keyboard', () => {
    render(
      <Table label="Pencocokan kolom" lebarMin={820}>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Kolom di Excel</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow perhatian>
            <TableCell>Tgl</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const wadah = screen.getByRole('region', { name: 'Pencocokan kolom' });
    expect(wadah.tabIndex).toBe(0);
    expect(wadah.className).toContain('overflow-x-auto');
    expect(screen.getByRole('columnheader', { name: 'Kolom di Excel' }).getAttribute('scope')).toBe(
      'col',
    );
    expect(screen.getByRole('table').style.minWidth).toBe('820px');
  });
});

describe('EmptyState', () => {
  it('menampilkan judul, penjelasan, dan satu tombol', () => {
    render(
      <EmptyState
        ikon={<span />}
        judul="Belum ada dashboard"
        deskripsi="Upload file Excel untuk membuat yang pertama."
        aksi={<Button>Upload file Excel</Button>}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Belum ada dashboard' })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});

describe('Toast', () => {
  it('menampilkan pemberitahuan lalu bisa ditutup', async () => {
    render(
      <ToastProvider>
        <Pemicu nada="galat" />
      </ToastProvider>,
    );
    await act(async () => {
      fireEvent.click(screen.getByText('Picu'));
    });
    expect(await screen.findByText('Upload terputus')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup pemberitahuan' }));
    await waitFor(() => expect(screen.queryByText('Upload terputus')).toBeNull());
  });

  it('useToast di luar ToastProvider memberi galat yang jelas', () => {
    const diam = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Pemicu />)).toThrow('ToastProvider');
    diam.mockRestore();
  });
});
