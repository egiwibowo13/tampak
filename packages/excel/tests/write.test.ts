import { describe, expect, it } from 'vitest';
import { read, utils, type WorkSheet } from 'xlsx';
import { readWorkbook } from '../src/read';
import { buildWorkbook, type ExportSheet } from '../src/write';
import { toFile } from './helpers';

const sales: ExportSheet = {
  name: 'Penjualan',
  columns: [
    { id: 'c_date', display_name: 'Tanggal', type: 'date' },
    { id: 'c_item', display_name: 'Barang', type: 'text' },
    { id: 'c_qty', display_name: 'Jumlah', type: 'number' },
    { id: 'c_total', display_name: 'Total', type: 'rupiah' },
    { id: 'c_margin', display_name: 'Margin', type: 'percent' },
  ],
  rows: [
    {
      values: {
        c_date: '2026-11-22',
        c_item: 'Kopi susu',
        c_qty: 2.5,
        c_total: 1500000,
        c_margin: 0.125,
      },
    },
    { values: { c_date: null, c_item: '', c_qty: 0, c_total: -25000, c_margin: null } },
  ],
};

const open = (bytes: Uint8Array) =>
  read(bytes, { cellNF: true, cellFormula: true, cellText: true });

const sheetAt = (bytes: Uint8Array, i = 0): WorkSheet => {
  const book = open(bytes);
  return book.Sheets[book.SheetNames[i] as string] as WorkSheet;
};

describe('buildWorkbook', () => {
  it('writes values that our own reader reads back with the same types', async () => {
    const [sheet] = await readWorkbook(toFile(buildWorkbook([sales]), 'export.xlsx'));

    expect(sheet?.cells[0]).toEqual(['Tanggal', 'Barang', 'Jumlah', 'Total', 'Margin']);
    expect(sheet?.cells[1]).toEqual(['2026-11-22', 'Kopi susu', 2.5, 1500000, 0.125]);
    expect(sheet?.styles[1]).toEqual(['date', 'general', 'general', 'currency', 'percent']);
    expect(sheet?.cells[2]).toEqual([null, null, 0, -25000]);
  });

  it('formats rupiah, dates, and percentages', () => {
    const ws = sheetAt(buildWorkbook([sales]));

    expect(ws.A2?.w).toBe('22/11/2026');
    expect(ws.D2?.w).toBe('Rp 1,500,000');
    expect(ws.D3?.w).toBe('-Rp 25,000');
    expect(ws.E2?.w).toBe('12.50%');
  });

  it('never turns user text into a formula', async () => {
    const attacks = [
      '=1+1',
      '+SUM(A1)',
      '-2+3',
      '@SUM(A1)',
      '=HYPERLINK("http://example.invalid","klik")',
      "=cmd|' /C calc'!A0",
      '\t=1+1',
      '<f>1+1</f>',
    ];
    const bytes = buildWorkbook([
      {
        name: '=1+1',
        columns: [{ id: 'c_a', display_name: '=A1', type: 'text' }],
        rows: attacks.map((c_a) => ({ values: { c_a } })),
      },
    ]);
    const ws = sheetAt(bytes);

    ['=A1', ...attacks].forEach((text, i) => {
      const cell = ws[utils.encode_cell({ r: i, c: 0 })];
      expect(cell?.t).toBe('s');
      expect(cell?.f).toBeUndefined();
      expect(cell?.l).toBeUndefined();
      expect(cell?.v).toBe(text);
    });
  });

  it('keeps text that does not fit the column type, and numbers in text columns unformatted', () => {
    const ws = sheetAt(
      buildWorkbook([
        {
          name: 'x',
          columns: [
            { id: 'c_d', display_name: 'd', type: 'date' },
            { id: 'c_t', display_name: 't', type: 'text' },
          ],
          rows: [
            { values: { c_d: '2026-02-30', c_t: 81234567890 } },
            { values: { c_d: '1900-01-05', c_t: '007' } },
          ],
        },
      ]),
    );

    expect(ws.A2?.v).toBe('2026-02-30');
    expect(ws.A3?.v).toBe('1900-01-05');
    expect(ws.B2?.w).toBe('81234567890');
    expect(ws.B3?.v).toBe('007');
  });

  it('makes one sheet per table with names Excel accepts', () => {
    const table = (name: string): ExportSheet => ({ name, columns: sales.columns, rows: [] });
    const long = 'Laporan penjualan cabang Bandung 2026';
    const names = open(
      buildWorkbook(
        ['Stok', 'stok', 'A/B: [c]?*\\', "'kutip'", '  ', 'History', long, long].map(table),
      ),
    ).SheetNames;

    expect(names).toEqual([
      'Stok',
      'stok (2)',
      'A B c',
      'kutip',
      'Data',
      'History (2)',
      'Laporan penjualan cabang Bandun',
      'Laporan penjualan cabang Ba (2)',
    ]);
  });

  it('survives control characters and very long text', async () => {
    const bytes = buildWorkbook([
      {
        name: 'x',
        columns: [{ id: 'c_a', display_name: 'a', type: 'text' }],
        rows: [{ values: { c_a: 'a\u0001b & <c>' } }, { values: { c_a: 'x'.repeat(40000) } }],
      },
    ]);
    const [sheet] = await readWorkbook(toFile(bytes, 'export.xlsx'));

    expect(sheet?.cells[1]?.[0]).toBe('a\u0001b & <c>');
    expect(sheet?.cells[2]?.[0]).toHaveLength(32767);
  });

  it('refuses an empty list of tables', () => {
    expect(() => buildWorkbook([])).toThrow();
  });
});
