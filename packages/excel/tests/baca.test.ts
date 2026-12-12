import { bacaGalat, type KodeGalat } from '@tampak/core';
import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { readWorkbook } from '../src';
import { berkas, ZONA_WAKTU } from './pembantu';

type Buat = { ws: XLSX.WorkSheet; nama?: string; sembunyi?: boolean };

function xlsx(sheet: Buat[], opsi: { date1904?: boolean; jenis?: XLSX.BookType } = {}): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [i, s] of sheet.entries()) {
    XLSX.utils.book_append_sheet(wb, s.ws, s.nama ?? `S${i + 1}`);
  }
  wb.Workbook = {
    Sheets: sheet.map((s) => ({ Hidden: s.sembunyi ? 1 : 0 })),
    WBProps: { date1904: opsi.date1904 ?? false },
  };
  return XLSX.write(wb, { type: 'buffer', bookType: opsi.jenis ?? 'xlsx' }) as Uint8Array;
}

const sheet = (sel: Record<string, XLSX.CellObject>, ref: string, merges?: XLSX.Range[]) =>
  ({ ...sel, '!ref': ref, ...(merges ? { '!merges': merges } : {}) }) as XLSX.WorkSheet;

async function galatDari(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return bacaGalat(e);
  }
  return null;
}

const kode = async (p: Promise<unknown>): Promise<KodeGalat | undefined> =>
  (await galatDari(p))?.kode;

describe('tanggal dan jam', () => {
  const sel = {
    A1: { t: 'n', v: 46331, z: 'dd/mm/yyyy' },
    A2: { t: 'n', v: 61, z: 'dd/mm/yyyy' },
    A3: { t: 'n', v: 60, z: 'dd/mm/yyyy' },
    A4: { t: 'n', v: 0.3125, z: 'hh:mm' },
    A5: { t: 'n', v: 46331.75, z: 'dd/mm/yyyy hh:mm' },
    A6: { t: 'n', v: 46331, z: '0' },
  } as Record<string, XLSX.CellObject>;

  it('1900: bug 29 Februari 1900 dan tanggal biasa', async () => {
    const [s] = await readWorkbook(berkas(xlsx([{ ws: sheet(sel, 'A1:A6') }])));
    expect(s?.sel.map((r) => r[0])).toEqual([
      '2026-11-05',
      '1900-03-01',
      60, // nomor 60 tidak ada di kalender, angkanya dibiarkan
      '07:30',
      '2026-11-05',
      46331,
    ]);
    expect(s?.gaya.map((r) => r[0])).toEqual([
      'tanggal',
      'tanggal',
      'umum',
      'jam',
      'tanggal',
      'umum',
    ]);
  });

  it('1904 (xlsx dan xls)', async () => {
    const s1904 = sheet({ A1: { t: 'n', v: 46331 - 1462, z: 'dd/mm/yyyy' } }, 'A1:A1');
    for (const jenis of ['xlsx', 'biff8'] as const) {
      const [s] = await readWorkbook(berkas(xlsx([{ ws: s1904 }], { date1904: true, jenis })));
      expect(s?.sel[0]?.[0]).toBe('2026-11-05');
    }
  });

  it('sama di semua zona waktu', async () => {
    const data = xlsx([{ ws: sheet(sel, 'A1:A6') }]);
    const hasil: string[] = [];
    for (const z of ZONA_WAKTU) {
      vi.stubEnv('TZ', z);
      hasil.push(JSON.stringify(await readWorkbook(berkas(data))));
    }
    vi.unstubAllEnvs();
    expect(new Set(hasil).size).toBe(1);
  });
});

describe('gaya dan tipe sel', () => {
  it('angka tidak menjadi teks, persen tetap pecahan, galat menjadi null', async () => {
    const ws = sheet(
      {
        A1: { t: 'n', v: 1500000, z: '"Rp" #,##0' },
        A2: { t: 'n', v: 0.125, z: '0.0%' },
        A3: { t: 'e', v: 7 },
        A4: { t: 'e', v: 23 },
        A5: { t: 'b', v: true },
        A6: { t: 's', v: '0812345678' },
        A7: { t: 'n', v: 812345678 },
        A8: { t: 's', v: '   ' },
      },
      'A1:A8',
    );
    for (const jenis of ['xlsx', 'biff8'] as const) {
      const [s] = await readWorkbook(berkas(xlsx([{ ws }], { jenis })));
      expect(s?.sel.slice(0, 7).map((r) => r[0])).toEqual([
        1500000,
        0.125,
        null,
        null,
        true,
        '0812345678',
        812345678,
      ]);
      expect(s?.gaya.slice(0, 7).map((r) => r[0])).toEqual([
        'mata_uang',
        'persen',
        'galat',
        'galat',
        'umum',
        'umum',
        'umum',
      ]);
      expect(s?.sel.length).toBe(7);
    }
  });

  it('rumus dibaca sebagai hasil terakhir', async () => {
    const ws = sheet(
      { A1: { t: 'n', v: 4 }, A2: { t: 'n', v: 6 }, A3: { t: 'n', v: 10, f: 'SUM(A1:A2)' } },
      'A1:A3',
    );
    const [s] = await readWorkbook(berkas(xlsx([{ ws }])));
    expect(s?.sel.map((r) => r[0])).toEqual([4, 6, 10]);
  });

  it('area dari sel terisi, bukan !ref, dan merge tidak disebar', async () => {
    const ws = sheet({ B2: { t: 's', v: 'Judul' }, B3: { t: 's', v: 'x' } }, 'A1:Z500', [
      { s: { r: 1, c: 1 }, e: { r: 1, c: 4 } },
    ]);
    const [s] = await readWorkbook(berkas(xlsx([{ ws }])));
    expect(s?.sel).toEqual([[], [null, 'Judul'], [null, 'x']]);
    expect(s?.gabungan).toEqual([{ baris_awal: 1, kolom_awal: 1, baris_akhir: 1, kolom_akhir: 4 }]);
  });

  it('sheet tersembunyi ikut dengan penanda', async () => {
    const a = sheet({ A1: { t: 's', v: 'a' } }, 'A1:A1');
    const hasil = await readWorkbook(berkas(xlsx([{ ws: a }, { ws: a, sembunyi: true }])));
    expect(hasil.map((s) => [s.indeks, s.tersembunyi])).toEqual([
      [0, false],
      [1, true],
    ]);
  });
});

describe('CSV', () => {
  const enc = (t: string) => new TextEncoder().encode(t);

  it('semua sel tetap teks mentah', async () => {
    const [s] = await readWorkbook(
      berkas('Tel;Tgl;Harga;Kode\n0812345678;05/11/2026;1.500;P0012\n', 'a.csv'),
    );
    expect(s?.sel[1]).toEqual(['0812345678', '05/11/2026', '1.500', 'P0012']);
    expect(s?.gaya[1]).toEqual(['umum', 'umum', 'umum', 'umum']);
  });

  it.each([
    ['titik koma', ';'],
    ['koma', ','],
    ['tab', '\t'],
  ])('pemisah %s terdeteksi', async (_n, p) => {
    const [s] = await readWorkbook(berkas(`a${p}b${p}c\n1${p}2${p}3\n4${p}5${p}6\n`));
    expect(s?.sel[1]).toEqual(['1', '2', '3']);
  });

  it('UTF 8 dengan dan tanpa BOM', async () => {
    const isi = 'Nama;Kota\nJosé;Medan\n';
    for (const data of [enc(isi), Uint8Array.from([0xef, 0xbb, 0xbf, ...enc(isi)])]) {
      const [s] = await readWorkbook(berkas(data));
      expect(s?.sel[0]).toEqual(['Nama', 'Kota']);
      expect(s?.sel[1]).toEqual(['José', 'Medan']);
    }
  });

  it('Windows 1252', async () => {
    const data = Uint8Array.from([
      ...enc('Nama;Kota\nJos'),
      0xe9,
      ...enc(';Medan '),
      0x96,
      ...enc(' Utara\n'),
    ]);
    const [s] = await readWorkbook(berkas(data));
    expect(s?.sel[1]).toEqual(['José', 'Medan – Utara']);
  });

  it('UTF 16 dengan BOM', async () => {
    const t = 'a;b\n1;2\n';
    const b = new Uint8Array(2 + t.length * 2);
    b.set([0xff, 0xfe]);
    for (let i = 0; i < t.length; i++) b[2 + i * 2] = t.charCodeAt(i);
    const [s] = await readWorkbook(berkas(b));
    expect(s?.sel).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('HTML bernama .xls dari aplikasi kasir', () => {
  const html =
    '<html><head><meta charset="utf-8"></head><body><table border=1>' +
    '<tr><td colspan=3>LAPORAN KASIR</td></tr>' +
    '<tr><td>Nama</td><td>Telepon</td><td>Total</td></tr>' +
    '<tr><td>Budi</td><td>0812345678</td><td>1.500.000</td></tr>' +
    '<tr><td>05/11/2026</td><td>12,5</td><td>&nbsp;</td></tr></table></body></html>';

  it('dibaca, semua sel tetap teks mentah, merge tercatat', async () => {
    const [s] = await readWorkbook(berkas(html, 'laporan.xls'));
    expect(s?.sel).toEqual([
      ['LAPORAN KASIR'],
      ['Nama', 'Telepon', 'Total'],
      ['Budi', '0812345678', '1.500.000'],
      ['05/11/2026', '12,5'],
    ]);
    expect(s?.gabungan).toEqual([{ baris_awal: 0, kolom_awal: 0, baris_akhir: 0, kolom_akhir: 2 }]);
  });

  it('HTML tanpa tabel ditolak', async () => {
    expect(await kode(readWorkbook(berkas('<html><body><p>Halo</p></body></html>')))).toBe(
      'format_tidak_didukung',
    );
  });
});

describe('galat', () => {
  it('file terlalu besar', async () => {
    expect(await kode(readWorkbook(berkas('a;b', 'x.csv', 10 * 1024 * 1024 + 1)))).toBe(
      'file_terlalu_besar',
    );
  });

  it('baris terlalu banyak (CSV dan xlsx)', async () => {
    const csv = `a;b\n${'1;2\n'.repeat(100_000)}`;
    expect(await kode(readWorkbook(berkas(csv)))).toBe('baris_terlalu_banyak');
    const aoa = Array.from({ length: 100_001 }, (_, i) => [i]);
    const data = xlsx([{ ws: XLSX.utils.aoa_to_sheet(aoa) }]);
    expect(await kode(readWorkbook(berkas(data)))).toBe('baris_terlalu_banyak');
  });

  it('sheet tersembunyi yang terlalu besar dikembalikan kosong, sheet terlihat tetap dibaca', async () => {
    const besar = XLSX.utils.aoa_to_sheet(Array.from({ length: 100_001 }, (_, i) => [i]));
    const kecil = sheet({ A1: { t: 's', v: 'ok' } }, 'A1:A1');
    const data = xlsx([{ ws: kecil }, { ws: besar, sembunyi: true }]);
    const hasil = await readWorkbook(berkas(data));
    expect(hasil[0]?.sel).toEqual([['ok']]);
    expect(hasil[1]).toMatchObject({ tersembunyi: true, sel: [], gaya: [], gabungan: [] });
    // Jika sheet itu terlihat, file ditolak.
    const terlihat = xlsx([{ ws: kecil }, { ws: besar }]);
    expect(await kode(readWorkbook(berkas(terlihat)))).toBe('baris_terlalu_banyak');
  });

  it('tepat 100 ribu baris masih lolos', async () => {
    const csv = `a;b\n${'1;2\n'.repeat(99_999)}`;
    const [s] = await readWorkbook(berkas(csv));
    expect(s?.sel.length).toBe(100_000);
  });

  it('file terkunci (xlsx dengan kata sandi)', async () => {
    const cfb = XLSX.CFB.utils.cfb_new();
    XLSX.CFB.utils.cfb_add(cfb, 'EncryptionInfo', new Uint8Array([4, 0, 4, 0]));
    XLSX.CFB.utils.cfb_add(cfb, 'EncryptedPackage', new Uint8Array(64));
    const data = XLSX.CFB.write(cfb, { type: 'buffer' }) as Uint8Array;
    const g = await galatDari(readWorkbook(berkas(data, 'x.xlsx')));
    expect(g?.kode).toBe('file_terkunci');
    expect(g?.pesan).toContain('kata sandi');
  });

  it('file rusak: xlsx terpotong, file kosong', async () => {
    const data = xlsx([{ ws: sheet({ A1: { t: 's', v: 'a' } }, 'A1:A1') }]);
    expect(await kode(readWorkbook(berkas(data.subarray(0, Math.floor(data.length / 2)))))).toBe(
      'file_rusak',
    );
    expect(await kode(readWorkbook(berkas(new Uint8Array(0))))).toBe('file_rusak');
  });

  it('format tidak didukung ditentukan dari isi, bukan nama', async () => {
    const pdf = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0, 0]);
    expect(await kode(readWorkbook(berkas(pdf, 'data.xlsx')))).toBe('format_tidak_didukung');
    const docx = new TextEncoder().encode('PK\x03\x04....[Content_Types].xml word/document.xml');
    expect(await kode(readWorkbook(berkas(docx, 'data.xlsx')))).toBe('format_tidak_didukung');
    expect(await kode(readWorkbook(berkas('{"a":1}', 'data.csv')))).toBe('format_tidak_didukung');
    expect(
      await kode(readWorkbook(berkas(Uint8Array.from([1, 2, 0, 3, 0, 0, 9]), 'data.csv'))),
    ).toBe('format_tidak_didukung');
  });

  it('xlsx yang diberi nama .csv tetap dibaca sebagai xlsx', async () => {
    const data = xlsx([{ ws: sheet({ A1: { t: 's', v: 'ok' } }, 'A1:A1') }]);
    const [s] = await readWorkbook(berkas(data, 'data.csv'));
    expect(s?.sel).toEqual([['ok']]);
  });

  it('pesan mengikuti teks UI: tanpa tanda hubung dan tanda seru', async () => {
    const pesan = [
      await galatDari(readWorkbook(berkas('a', 'x', 99_999_999))),
      await galatDari(readWorkbook(berkas(new Uint8Array(0)))),
      await galatDari(readWorkbook(berkas('<p>x</p>'))),
      await galatDari(readWorkbook(berkas(`a;b\n${'1;2\n'.repeat(100_000)}`))),
    ].map((g) => g?.pesan ?? '');
    for (const p of pesan) {
      expect(p).not.toBe('');
      expect(p).not.toMatch(/[-!]/);
    }
  });
});
