import { type ErrorCode, readAppError } from '@tampak/core';
import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { readWorkbook } from '../src';
import { TIME_ZONES, toFile } from './helpers';

type Built = { ws: XLSX.WorkSheet; name?: string; hidden?: boolean };

function workbook(
  sheets: Built[],
  options: { date1904?: boolean; kind?: XLSX.BookType } = {},
): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [i, s] of sheets.entries()) {
    XLSX.utils.book_append_sheet(wb, s.ws, s.name ?? `S${i + 1}`);
  }
  wb.Workbook = {
    Sheets: sheets.map((s) => ({ Hidden: s.hidden ? 1 : 0 })),
    WBProps: { date1904: options.date1904 ?? false },
  };
  return XLSX.write(wb, { type: 'buffer', bookType: options.kind ?? 'xlsx' }) as Uint8Array;
}

const sheet = (cells: Record<string, XLSX.CellObject>, ref: string, merges?: XLSX.Range[]) =>
  ({ ...cells, '!ref': ref, ...(merges ? { '!merges': merges } : {}) }) as XLSX.WorkSheet;

async function errorOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return readAppError(e);
  }
  return null;
}

const codeOf = async (p: Promise<unknown>): Promise<ErrorCode | undefined> =>
  (await errorOf(p))?.code;

describe('date and time', () => {
  const cells = {
    A1: { t: 'n', v: 46331, z: 'dd/mm/yyyy' },
    A2: { t: 'n', v: 61, z: 'dd/mm/yyyy' },
    A3: { t: 'n', v: 60, z: 'dd/mm/yyyy' },
    A4: { t: 'n', v: 0.3125, z: 'hh:mm' },
    A5: { t: 'n', v: 46331.75, z: 'dd/mm/yyyy hh:mm' },
    A6: { t: 'n', v: 46331, z: '0' },
  } as Record<string, XLSX.CellObject>;

  it('1900: 29 February 1900 bug and ordinary dates', async () => {
    const [s] = await readWorkbook(toFile(workbook([{ ws: sheet(cells, 'A1:A6') }])));
    expect(s?.cells.map((r) => r[0])).toEqual([
      '2026-11-05',
      '1900-03-01',
      60, // serial 60 is not in the calendar, so the number is kept
      '07:30',
      '2026-11-05',
      46331,
    ]);
    expect(s?.styles.map((r) => r[0])).toEqual([
      'date',
      'date',
      'general',
      'time',
      'date',
      'general',
    ]);
  });

  it('1904 (xlsx and xls)', async () => {
    const s1904 = sheet({ A1: { t: 'n', v: 46331 - 1462, z: 'dd/mm/yyyy' } }, 'A1:A1');
    for (const kind of ['xlsx', 'biff8'] as const) {
      const [s] = await readWorkbook(toFile(workbook([{ ws: s1904 }], { date1904: true, kind })));
      expect(s?.cells[0]?.[0]).toBe('2026-11-05');
    }
  });

  it('same result in every time zone', async () => {
    const data = workbook([{ ws: sheet(cells, 'A1:A6') }]);
    const results: string[] = [];
    for (const zone of TIME_ZONES) {
      vi.stubEnv('TZ', zone);
      results.push(JSON.stringify(await readWorkbook(toFile(data))));
    }
    vi.unstubAllEnvs();
    expect(new Set(results).size).toBe(1);
  });
});

describe('style and cell type', () => {
  it('numbers stay numbers, percent stays a fraction, error cells become null', async () => {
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
    for (const kind of ['xlsx', 'biff8'] as const) {
      const [s] = await readWorkbook(toFile(workbook([{ ws }], { kind })));
      expect(s?.cells.slice(0, 7).map((r) => r[0])).toEqual([
        1500000,
        0.125,
        null,
        null,
        true,
        '0812345678',
        812345678,
      ]);
      expect(s?.styles.slice(0, 7).map((r) => r[0])).toEqual([
        'currency',
        'percent',
        'error',
        'error',
        'general',
        'general',
        'general',
      ]);
      expect(s?.cells.length).toBe(7);
    }
  });

  it('formulas are read as their last result', async () => {
    const ws = sheet(
      { A1: { t: 'n', v: 4 }, A2: { t: 'n', v: 6 }, A3: { t: 'n', v: 10, f: 'SUM(A1:A2)' } },
      'A1:A3',
    );
    const [s] = await readWorkbook(toFile(workbook([{ ws }])));
    expect(s?.cells.map((r) => r[0])).toEqual([4, 6, 10]);
  });

  it('area comes from filled cells, not !ref, and merges are not copied', async () => {
    const ws = sheet({ B2: { t: 's', v: 'Judul' }, B3: { t: 's', v: 'x' } }, 'A1:Z500', [
      { s: { r: 1, c: 1 }, e: { r: 1, c: 4 } },
    ]);
    const [s] = await readWorkbook(toFile(workbook([{ ws }])));
    expect(s?.cells).toEqual([[], [null, 'Judul'], [null, 'x']]);
    expect(s?.merges).toEqual([{ row_start: 1, col_start: 1, row_end: 1, col_end: 4 }]);
  });

  it('hidden sheets are returned with a marker', async () => {
    const a = sheet({ A1: { t: 's', v: 'a' } }, 'A1:A1');
    const result = await readWorkbook(toFile(workbook([{ ws: a }, { ws: a, hidden: true }])));
    expect(result.map((s) => [s.index, s.hidden])).toEqual([
      [0, false],
      [1, true],
    ]);
  });
});

describe('CSV', () => {
  const enc = (t: string) => new TextEncoder().encode(t);

  it('all cells stay raw text', async () => {
    const [s] = await readWorkbook(
      toFile('Tel;Tgl;Harga;Kode\n0812345678;05/11/2026;1.500;P0012\n', 'a.csv'),
    );
    expect(s?.cells[1]).toEqual(['0812345678', '05/11/2026', '1.500', 'P0012']);
    expect(s?.styles[1]).toEqual(['general', 'general', 'general', 'general']);
  });

  it.each([
    ['semicolon', ';'],
    ['comma', ','],
    ['tab', '\t'],
  ])('%s delimiter is detected', async (_name, p) => {
    const [s] = await readWorkbook(toFile(`a${p}b${p}c\n1${p}2${p}3\n4${p}5${p}6\n`));
    expect(s?.cells[1]).toEqual(['1', '2', '3']);
  });

  it('UTF 8 with and without BOM', async () => {
    const content = 'Nama;Kota\nJosé;Medan\n';
    for (const data of [enc(content), Uint8Array.from([0xef, 0xbb, 0xbf, ...enc(content)])]) {
      const [s] = await readWorkbook(toFile(data));
      expect(s?.cells[0]).toEqual(['Nama', 'Kota']);
      expect(s?.cells[1]).toEqual(['José', 'Medan']);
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
    const [s] = await readWorkbook(toFile(data));
    expect(s?.cells[1]).toEqual(['José', 'Medan – Utara']);
  });

  it('UTF 16 with BOM', async () => {
    const t = 'a;b\n1;2\n';
    const b = new Uint8Array(2 + t.length * 2);
    b.set([0xff, 0xfe]);
    for (let i = 0; i < t.length; i++) b[2 + i * 2] = t.charCodeAt(i);
    const [s] = await readWorkbook(toFile(b));
    expect(s?.cells).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('HTML named .xls from a cashier app', () => {
  const html =
    '<html><head><meta charset="utf-8"></head><body><table border=1>' +
    '<tr><td colspan=3>LAPORAN KASIR</td></tr>' +
    '<tr><td>Nama</td><td>Telepon</td><td>Total</td></tr>' +
    '<tr><td>Budi</td><td>0812345678</td><td>1.500.000</td></tr>' +
    '<tr><td>05/11/2026</td><td>12,5</td><td>&nbsp;</td></tr></table></body></html>';

  it('read, all cells stay raw text, merge is recorded', async () => {
    const [s] = await readWorkbook(toFile(html, 'laporan.xls'));
    expect(s?.cells).toEqual([
      ['LAPORAN KASIR'],
      ['Nama', 'Telepon', 'Total'],
      ['Budi', '0812345678', '1.500.000'],
      ['05/11/2026', '12,5'],
    ]);
    expect(s?.merges).toEqual([{ row_start: 0, col_start: 0, row_end: 0, col_end: 2 }]);
  });

  it('HTML without a table is rejected', async () => {
    expect(await codeOf(readWorkbook(toFile('<html><body><p>Halo</p></body></html>')))).toBe(
      'unsupported_format',
    );
  });
});

describe('errors', () => {
  it('file too large', async () => {
    expect(await codeOf(readWorkbook(toFile('a;b', 'x.csv', 10 * 1024 * 1024 + 1)))).toBe(
      'file_too_large',
    );
  });

  it('too many rows (CSV and xlsx)', async () => {
    const csv = `a;b\n${'1;2\n'.repeat(100_000)}`;
    expect(await codeOf(readWorkbook(toFile(csv)))).toBe('too_many_rows');
    const aoa = Array.from({ length: 100_001 }, (_, i) => [i]);
    const data = workbook([{ ws: XLSX.utils.aoa_to_sheet(aoa) }]);
    expect(await codeOf(readWorkbook(toFile(data)))).toBe('too_many_rows');
  });

  it('a hidden sheet that is too large is returned empty, a visible sheet is still read', async () => {
    const big = XLSX.utils.aoa_to_sheet(Array.from({ length: 100_001 }, (_, i) => [i]));
    const small = sheet({ A1: { t: 's', v: 'ok' } }, 'A1:A1');
    const data = workbook([{ ws: small }, { ws: big, hidden: true }]);
    const result = await readWorkbook(toFile(data));
    expect(result[0]?.cells).toEqual([['ok']]);
    expect(result[1]).toMatchObject({ hidden: true, cells: [], styles: [], merges: [] });
    // If that sheet is visible, the file is rejected.
    const visible = workbook([{ ws: small }, { ws: big }]);
    expect(await codeOf(readWorkbook(toFile(visible)))).toBe('too_many_rows');
  });

  it('exactly 100 thousand rows is still accepted', async () => {
    const csv = `a;b\n${'1;2\n'.repeat(99_999)}`;
    const [s] = await readWorkbook(toFile(csv));
    expect(s?.cells.length).toBe(100_000);
  });

  it('locked file (xlsx with a password)', async () => {
    const cfb = XLSX.CFB.utils.cfb_new();
    XLSX.CFB.utils.cfb_add(cfb, 'EncryptionInfo', new Uint8Array([4, 0, 4, 0]));
    XLSX.CFB.utils.cfb_add(cfb, 'EncryptedPackage', new Uint8Array(64));
    const data = XLSX.CFB.write(cfb, { type: 'buffer' }) as Uint8Array;
    const e = await errorOf(readWorkbook(toFile(data, 'x.xlsx')));
    expect(e?.code).toBe('file_locked');
    expect(e?.message).toContain('kata sandi');
  });

  it('corrupt file: truncated xlsx, empty file', async () => {
    const data = workbook([{ ws: sheet({ A1: { t: 's', v: 'a' } }, 'A1:A1') }]);
    expect(await codeOf(readWorkbook(toFile(data.subarray(0, Math.floor(data.length / 2)))))).toBe(
      'file_corrupt',
    );
    expect(await codeOf(readWorkbook(toFile(new Uint8Array(0))))).toBe('file_corrupt');
  });

  it('unsupported format is decided from the content, not the name', async () => {
    const pdf = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0, 0]);
    expect(await codeOf(readWorkbook(toFile(pdf, 'data.xlsx')))).toBe('unsupported_format');
    const docx = new TextEncoder().encode('PK\x03\x04....[Content_Types].xml word/document.xml');
    expect(await codeOf(readWorkbook(toFile(docx, 'data.xlsx')))).toBe('unsupported_format');
    expect(await codeOf(readWorkbook(toFile('{"a":1}', 'data.csv')))).toBe('unsupported_format');
    expect(
      await codeOf(readWorkbook(toFile(Uint8Array.from([1, 2, 0, 3, 0, 0, 9]), 'data.csv'))),
    ).toBe('unsupported_format');
  });

  it('xlsx named .csv is still read as xlsx', async () => {
    const data = workbook([{ ws: sheet({ A1: { t: 's', v: 'ok' } }, 'A1:A1') }]);
    const [s] = await readWorkbook(toFile(data, 'data.csv'));
    expect(s?.cells).toEqual([['ok']]);
  });

  it('messages follow the UI text rules: no hyphen and no exclamation mark', async () => {
    const messages = [
      await errorOf(readWorkbook(toFile('a', 'x', 99_999_999))),
      await errorOf(readWorkbook(toFile(new Uint8Array(0)))),
      await errorOf(readWorkbook(toFile('<p>x</p>'))),
      await errorOf(readWorkbook(toFile(`a;b\n${'1;2\n'.repeat(100_000)}`))),
    ].map((g) => g?.message ?? '');
    for (const m of messages) {
      expect(m).not.toBe('');
      expect(m).not.toMatch(/[-!]/);
    }
  });
});
