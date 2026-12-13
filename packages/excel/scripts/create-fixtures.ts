// Creates five fixtures in /fixtures, each with an .expected.json file. Run it again at any time.
// The output is the same because all randomness uses a fixed seed:
//
//   node packages/excel/scripts/create-fixtures.ts
//
// All names, businesses, and phone numbers here are made up. Expected values are computed from the
// data model in this script, not from the result of `readWorkbook`, so that the tests prove something.

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'fixtures');

// ---------------------------------------------------------------------------------------------
// Seeded random numbers

function random(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T,
  };
}

// ---------------------------------------------------------------------------------------------
// Cell model

type Style = 'general' | 'date' | 'time' | 'currency' | 'percent' | 'error';
type Value = string | number | boolean | null;
type Cell = {
  value: Value;
  style: Style;
  /** SheetJS cell type. */
  type: 's' | 'n' | 'e' | 'b';
  /** Raw value written to the file, such as a serial number. */
  raw?: number | string;
  format?: string;
  formula?: string;
};
type Grid = (Cell | null)[][];

const FORMAT_RUPIAH = '_("Rp"* #,##0_);_("Rp"* \\(#,##0\\);_("Rp"* "-"_);_(@_)';
const ERROR_CODES: Record<string, number> = {
  '#NULL!': 0,
  '#DIV/0!': 7,
  '#VALUE!': 15,
  '#REF!': 23,
  '#NAME?': 29,
  '#NUM!': 36,
  '#N/A': 42,
};

const textCell = (value: string): Cell => ({ value, style: 'general', type: 's' });
const numCell = (value: number, format = 'General'): Cell => ({
  value,
  style: 'general',
  type: 'n',
  raw: value,
  format,
});
const moneyCell = (value: number, format = FORMAT_RUPIAH): Cell => ({
  value,
  style: 'currency',
  type: 'n',
  raw: value,
  format,
});
const percentCell = (value: number): Cell => ({
  value,
  style: 'percent',
  type: 'n',
  raw: value,
  format: '0%',
});
const errorCell = (code: string): Cell => ({
  value: null,
  style: 'error',
  type: 'e',
  raw: ERROR_CODES[code] as number,
});
const withFormula = (cell: Cell, formula: string): Cell => ({ ...cell, formula });

const DAY_MS = 86_400_000;
const serialOfDate = (iso: string, date1904 = false) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const start = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return (Date.UTC(y, m - 1, d) - start) / DAY_MS;
};
const dateCell = (iso: string, format = 'dd/mm/yyyy'): Cell => ({
  value: iso,
  style: 'date',
  type: 'n',
  raw: serialOfDate(iso),
  format,
});
const timeCell = (hhmm: string, format = 'hh:mm'): Cell => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return { value: hhmm, style: 'time', type: 'n', raw: (h * 60 + m) / 1440, format };
};

const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

// ---------------------------------------------------------------------------------------------
// Writing

type Merge = { s: { r: number; c: number }; e: { r: number; c: number } };

function buildSheet(grid: Grid, merges: Merge[] = [], fakeRef?: string): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  let maxR = 0;
  let maxC = 0;
  grid.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (!cell) return;
      const sheetCell: XLSX.CellObject =
        cell.type === 'e'
          ? { t: 'e', v: cell.raw as number }
          : cell.type === 's'
            ? { t: 's', v: cell.value as string }
            : { t: cell.type, v: cell.raw as number, z: cell.format };
      if (cell.formula) sheetCell.f = cell.formula;
      ws[XLSX.utils.encode_cell({ r, c })] = sheetCell;
      maxR = Math.max(maxR, r);
      maxC = Math.max(maxC, c);
    });
  });
  // The reference range is set by hand when needed, so that it can be larger than the content.
  ws['!ref'] = fakeRef ?? XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
  if (merges.length) ws['!merges'] = merges;
  return ws;
}

function writeBook(
  fileName: string,
  bookType: XLSX.BookType,
  sheets: { name: string; ws: XLSX.WorkSheet; hidden?: boolean }[],
) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) XLSX.utils.book_append_sheet(wb, s.ws, s.name);
  wb.Workbook = { Sheets: sheets.map((s) => ({ Hidden: s.hidden ? 1 : 0 })) };
  const data = XLSX.write(wb, { type: 'buffer', bookType, compression: true }) as Uint8Array;
  writeFileSync(join(FOLDER, fileName), data);
}

// ---------------------------------------------------------------------------------------------
// Expected values

type ExpectedSheet = {
  name: string;
  index: number;
  hidden: boolean;
  row_count: number;
  merges: string[];
  head_cells: Value[][];
  head_styles: (Style | null)[][];
  tail: { start_row: number; cells: Value[][]; styles: (Style | null)[][] };
  fingerprint: string;
};

function summarize(grid: Grid) {
  const cells: Value[][] = [];
  const styles: (Style | null)[][] = [];
  for (const row of grid) {
    const values = row.map((cell) => (cell ? cell.value : null));
    const rowStyles = row.map((cell) => (cell ? cell.style : null));
    while (values.length && rowStyles[rowStyles.length - 1] === null) {
      values.pop();
      rowStyles.pop();
    }
    cells.push(values);
    styles.push(rowStyles);
  }
  while (cells.length && cells[cells.length - 1]?.length === 0) {
    cells.pop();
    styles.pop();
  }
  return { cells, styles };
}

function expectedSheet(
  name: string,
  index: number,
  hidden: boolean,
  grid: Grid,
  merges: Merge[] = [],
  headRows = 12,
): ExpectedSheet {
  const { cells, styles } = summarize(grid);
  const tailStart = Math.max(0, cells.length - 3);
  return {
    name,
    index,
    hidden,
    row_count: cells.length,
    merges: merges.map((g) => XLSX.utils.encode_range(g)),
    head_cells: cells.slice(0, headRows),
    head_styles: styles.slice(0, headRows),
    tail: {
      start_row: tailStart + 1,
      cells: cells.slice(tailStart),
      styles: styles.slice(tailStart),
    },
    fingerprint: createHash('sha256').update(JSON.stringify({ cells, styles })).digest('hex'),
  };
}

function writeExpected(fileName: string, data: object) {
  writeFileSync(
    join(FOLDER, `${fileName.replace(/\.[^.]+$/, '')}.expected.json`),
    `${JSON.stringify(data, null, 2)}\n`,
  );
}

// ---------------------------------------------------------------------------------------------
// Made-up data

const FIRST_NAMES = [
  'Ratna',
  'Dewi',
  'Agus',
  'Budi',
  'Siti',
  'Joko',
  'Wawan',
  'Lestari',
  'Hendra',
  'Maya',
  'Putri',
  'Rizky',
  'Yuni',
  'Dimas',
  'Nia',
  'Fajar',
];
const LAST_NAMES = [
  'Santoso',
  'Wijaya',
  'Lubis',
  'Pratama',
  'Hartono',
  'Nasution',
  'Kusuma',
  'Siregar',
  'Permata',
  'Setiawan',
  'Rahman',
  'Halim',
];
const personName = (r: ReturnType<typeof random>) => `${r.pick(FIRST_NAMES)} ${r.pick(LAST_NAMES)}`;

// ---------------------------------------------------------------------------------------------
// 1. Clean table

function cleanSales() {
  const r = random(20261201);
  const products = [
    ['KP-001', 'Kopi Susu Gula Aren', 18000],
    ['KP-002', 'Americano', 15000],
    ['KP-003', 'Teh Tarik', 14000],
    ['MK-010', 'Roti Bakar Cokelat', 22000],
    ['MK-011', 'Nasi Goreng Kampung', 28000],
    ['MK-012', 'Mie Kuah Pedas', 25000],
    ['SN-100', 'Kentang Goreng', 16000],
    ['P0012', 'Paket Hemat Berdua', 45000],
  ] as const;
  const grid: Grid = [
    ['Tanggal', 'Kode', 'Produk', 'Qty', 'Harga', 'Diskon', 'Total'].map(textCell),
  ];
  let total = 0;
  for (let i = 0; i < 300; i++) {
    const day = addDays('2026-09-01', Math.min(89, Math.floor(i / 3.4)));
    const [code, name, price] = r.pick(products);
    const qty = r.int(1, weekday(day) === 0 || weekday(day) === 6 ? 8 : 4);
    const discount = i === 117 ? 0 : r.pick([0, 0, 0, 0.05, 0.1]);
    const amount = Math.round(qty * price * (1 - discount));
    total += amount;
    const row = i + 2;
    grid.push([
      dateCell(day),
      textCell(code),
      textCell(name),
      numCell(qty),
      moneyCell(price),
      // One row without any discount: an empty cell, not zero.
      i === 117 ? null : percentCell(discount),
      withFormula(moneyCell(amount, '"Rp" #,##0'), `ROUND(D${row}*E${row}*(1-F${row}),0)`),
    ]);
  }
  const ws = buildSheet(grid, [], 'A1:J400');
  writeBook('clean-sales.xlsx', 'xlsx', [{ name: 'Penjualan', ws }]);

  const columns = [
    ['A', 'Tanggal', 'date'],
    ['B', 'Kode', 'text'],
    ['C', 'Produk', 'text'],
    ['D', 'Qty', 'number'],
    ['E', 'Harga', 'rupiah'],
    ['F', 'Diskon', 'percent'],
    ['G', 'Total', 'rupiah'],
  ].map(([sourceColumn, originalName, type]) => ({
    source_column: sourceColumn,
    original_name: originalName,
    type,
  }));
  writeExpected('clean-sales.xlsx', {
    version: 1,
    file: 'clean-sales.xlsx',
    kind: 'xlsx',
    pattern:
      'Clean table from A1, one header row, formula with a stored result, date and rupiah formats, codes with a leading zero, !ref much larger than the content',
    notes: [
      '!ref in the file is A1:J400, the actual content is A1:G301',
      'Total is the formula ROUND(D*E*(1-F)): the reader must use its last result',
      `Sum of all Total: ${total}`,
    ],
    reading: { sheets: [expectedSheet('Penjualan', 0, false, grid)] },
    detection: {
      main_sheet: 'Penjualan',
      area: 'A1:G301',
      header_row: 1,
      header_row_count: 1,
      data_row_count: 300,
      columns,
      discarded: [],
    },
  });
}

// ---------------------------------------------------------------------------------------------
// 2. Report title, merged cells, subtotals

function reportTitleSubtotal() {
  const r = random(20261202);
  const catalog: Record<string, [string, number][]> = {
    Sembako: [
      ['Beras 5 kg', 68000],
      ['Minyak Goreng 2 L', 38000],
      ['Gula Pasir 1 kg', 17000],
    ],
    Minuman: [
      ['Teh Botol', 6500],
      ['Air Mineral 600 ml', 4000],
      ['Susu UHT', 7500],
    ],
    'Perawatan Diri': [
      ['Total Care Shampoo', 24500],
      ['Sabun Mandi', 5500],
      ['Pasta Gigi', 12500],
    ],
  };
  const grid: Grid = [];
  const merges: Merge[] = [];
  const emptyRow = (): (Cell | null)[] => [null, null, null, null, null, null];
  const title = (text: string) => {
    const row = emptyRow();
    row[0] = textCell(text);
    merges.push({ s: { r: grid.length, c: 0 }, e: { r: grid.length, c: 5 } });
    grid.push(row);
  };
  title('LAPORAN PENJUALAN MINGGUAN');
  title('Warung Sembako Harapan Baru');
  title('Periode 1 sampai 14 November 2026');
  grid.push(emptyRow());
  grid.push(['Produk', 'Kategori', 'Tanggal', 'Qty', 'Harga Satuan', 'Jumlah'].map(textCell));
  const headerRow = grid.length; // Excel row number
  const discarded: { row: number; reason: string }[] = [];
  let dataRows = 0;
  let grandTotal = 0;
  const subtotalRefs: string[] = [];
  const priceNotes: string[] = [];

  for (let week = 0; week < 2; week++) {
    const blockStart = grid.length;
    for (const [category, list] of Object.entries(catalog)) {
      const categoryStart = grid.length;
      const count = r.int(2, 4);
      for (let i = 0; i < count; i++) {
        const [name, price] = r.pick(list);
        const day = addDays('2026-11-01', week * 7 + r.int(0, 6));
        const qty = r.int(1, 12);
        const row = grid.length + 1;
        const priceCell =
          // One price cell is typed as text: it stays text when read.
          week === 1 && category === 'Minuman' && i === 0
            ? textCell(`Rp ${String(price).replace(/\B(?=(\d{3})+(?!\d))/g, '.')},-`)
            : moneyCell(price);
        if (priceCell.type === 's') priceNotes.push(`F${row}`);
        grid.push([
          textCell(name),
          i === 0 ? textCell(category) : null,
          dateCell(day, 'd mmmm yyyy'),
          numCell(qty),
          priceCell,
          priceCell.type === 's'
            ? moneyCell(qty * price)
            : withFormula(moneyCell(qty * price), `D${row}*E${row}`),
        ]);
        dataRows++;
        grandTotal += qty * price;
      }
      if (count > 1) {
        merges.push({ s: { r: categoryStart, c: 1 }, e: { r: grid.length - 1, c: 1 } });
      }
    }
    // Weekly subtotal: label in the first column, only the Jumlah column is filled.
    const from = blockStart + 1;
    const to = grid.length;
    let sum = 0;
    for (let i = blockStart; i < grid.length; i++) sum += (grid[i]?.[5]?.value as number) ?? 0;
    const row = emptyRow();
    row[0] = textCell(`Total Minggu ${week + 1}`);
    row[5] = withFormula(moneyCell(sum), `SUM(F${from}:F${to})`);
    grid.push(row);
    subtotalRefs.push(`F${grid.length}`);
    discarded.push({ row: grid.length, reason: 'total' });
    grid.push(emptyRow());
    discarded.push({ row: grid.length, reason: 'empty' });
  }
  const totalRow = emptyRow();
  totalRow[0] = textCell('TOTAL');
  totalRow[5] = withFormula(moneyCell(grandTotal), `${subtotalRefs.join('+')}`);
  grid.push(totalRow);
  discarded.push({ row: grid.length, reason: 'total' });
  grid.push(emptyRow());
  const footer = emptyRow();
  footer[0] = textCell('Dicetak oleh: Admin Toko, 15/11/2026');
  grid.push(footer);
  discarded.push({ row: grid.length, reason: 'note' });

  const ws = buildSheet(grid, merges);
  writeBook('report-title-subtotal.xlsx', 'xlsx', [{ name: 'Laporan', ws }]);

  writeExpected('report-title-subtotal.xlsx', {
    version: 1,
    file: 'report-title-subtotal.xlsx',
    kind: 'xlsx',
    pattern:
      'Three report title rows with merged cells, empty rows, weekly subtotals, a grand total, a note at the bottom, categories merged downward, a product named "Total Care Shampoo", one price typed as text',
    notes: [
      'A merged cell only holds its value in the top left, readWorkbook does not copy it',
      `Prices typed as text: ${priceNotes.join(', ')}`,
      'The row "Total Care Shampoo" is a product, not a total',
      'The Jumlah value on rows with a text price is a plain number, not a formula',
    ],
    reading: { sheets: [expectedSheet('Laporan', 0, false, grid, merges, 20)] },
    detection: {
      main_sheet: 'Laporan',
      header_row: headerRow,
      header_row_count: 1,
      data_row_count: dataRows,
      columns: [
        { source_column: 'A', original_name: 'Produk', type: 'text' },
        { source_column: 'B', original_name: 'Kategori', type: 'text' },
        { source_column: 'C', original_name: 'Tanggal', type: 'date' },
        { source_column: 'D', original_name: 'Qty', type: 'number' },
        { source_column: 'E', original_name: 'Harga Satuan', type: 'rupiah' },
        { source_column: 'F', original_name: 'Jumlah', type: 'rupiah' },
      ],
      discarded,
      note: 'Empty category below a merged cell must be filled from above by detection',
    },
  });
}

// ---------------------------------------------------------------------------------------------
// 3. CSV with semicolons, Windows 1252, Indonesian numbers

const WIN1252: Record<string, number> = {
  '€': 0x80,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '–': 0x96,
  '—': 0x97,
};
function toWindows1252(text: string): Uint8Array {
  const out: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) as number;
    if (code < 0x80 || (code >= 0xa0 && code <= 0xff)) out.push(code);
    else if (WIN1252[ch] !== undefined) out.push(WIN1252[ch] as number);
    else throw new Error(`Character ${ch} does not exist in Windows 1252`);
  }
  return Uint8Array.from(out);
}

const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const quote = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

function csvSemicolon() {
  const r = random(20261203);
  const products = [
    ['Kopi Café Senja', 35000],
    ['Es Teh – Jumbo', 12000],
    ['Rendang — porsi spesial', 58000],
    ['Beras Pandan Wangi (kg)', 14500],
    ['Telur Ayam (kg)', 31000],
    ['Cabai Rawit (kg)', 62000],
    ['Paket Catering Kantor', 1500000],
  ] as const;
  const header = [
    'Tanggal',
    'Nama Pelanggan',
    'Telepon',
    'Produk',
    'Qty',
    'Harga',
    'Total',
    'Keterangan',
  ];
  const rows: string[][] = [header];
  for (let i = 0; i < 120; i++) {
    // Days above 12 appear, so the reading as day/month/year is clear.
    const day = addDays('2026-10-01', Math.floor(i / 2.6));
    const [y, m, d] = day.split('-') as [string, string, string];
    const [name, price] = r.pick(products);
    const heavy = /\(kg\)/.test(name);
    const qty = heavy ? r.int(2, 40) / 2 : r.int(1, 6);
    const qtyText = String(qty).replace('.', ',');
    const isReturn = i % 37 === 36;
    const total = qty * price * (isReturn ? -1 : 1);
    const totalText = isReturn
      ? `(${thousands(Math.abs(total))})`
      : i % 11 === 5
        ? `Rp ${thousands(total)},-`
        : thousands(total);
    const priceText = i % 11 === 5 ? `Rp ${thousands(price)},-` : thousands(price);
    const phone = i % 9 === 4 ? '' : `0812000${String(10000 + r.int(0, 89999))}`;
    const note =
      i === 20
        ? 'Kirim ke gudang; lantai 2'
        : i === 21
          ? 'Pesan: "jangan pakai plastik"\nkirim sore'
          : i === 22
            ? '   '
            : '';
    rows.push([`${d}/${m}/${y}`, personName(r), phone, name, qtyText, priceText, totalText, note]);
  }
  const csvText = `${rows.map((row) => row.map(quote).join(';')).join('\r\n')}\r\n`;
  writeFileSync(join(FOLDER, 'csv-semicolon.csv'), toWindows1252(csvText));

  const grid: Grid = rows.map((row) => row.map((v) => (v.trim() === '' ? null : textCell(v))));
  writeExpected('csv-semicolon.csv', {
    version: 1,
    file: 'csv-semicolon.csv',
    kind: 'csv',
    pattern:
      'Semicolon CSV in Windows 1252 (é, en dash, em dash), numbers "1.500.000", "Rp 980.000,-", "(500.000)", Qty "12,5", phone numbers with a leading 0, day/month/year dates, cells with quotes and line breaks',
    notes: [
      'All cells stay raw text with style general, empty cells or cells with only spaces become null',
      'Negative totals are written as (1.500.000) on return rows',
    ],
    reading: { sheets: [expectedSheet('Sheet1', 0, false, grid)] },
    detection: {
      main_sheet: 'Sheet1',
      header_row: 1,
      header_row_count: 1,
      data_row_count: 120,
      columns: [
        {
          source_column: 'A',
          original_name: 'Tanggal',
          type: 'date',
          text_format: { date_order: 'day_first' },
        },
        { source_column: 'B', original_name: 'Nama Pelanggan', type: 'text' },
        { source_column: 'C', original_name: 'Telepon', type: 'text' },
        { source_column: 'D', original_name: 'Produk', type: 'text' },
        { source_column: 'E', original_name: 'Qty', type: 'number', text_format: { decimal: ',' } },
        {
          source_column: 'F',
          original_name: 'Harga',
          type: 'rupiah',
          text_format: { decimal: ',' },
        },
        {
          source_column: 'G',
          original_name: 'Total',
          type: 'rupiah',
          text_format: { decimal: ',' },
        },
        { source_column: 'H', original_name: 'Keterangan', type: 'text' },
      ],
      discarded: [],
    },
  });
}

// ---------------------------------------------------------------------------------------------
// 4. Old .xls (BIFF8): cash book

function xlsLegacyCash() {
  const r = random(20261204);
  const grid: Grid = [
    ['Tanggal', 'Jam', 'Keterangan', 'Masuk', 'Keluar', 'Persen Keluar'].map(textCell),
  ];
  const descriptions = [
    ['Penjualan tunai', 'in'],
    ['Penjualan QRIS', 'in'],
    ['Beli bahan baku', 'out'],
    ['Bayar listrik', 'out'],
    ['Gaji karyawan', 'out'],
    ['Ongkos kirim', 'out'],
    ['Setoran bank', 'out'],
  ] as const;
  let errorCount = 0;
  for (let i = 0; i < 150; i++) {
    const day = addDays('2026-10-01', Math.floor(i / 2.5));
    const [description, direction] = r.pick(descriptions);
    const amount = r.int(20, 4000) * 500;
    const inflow = direction === 'in' ? amount : 0;
    const outflow = direction === 'out' ? amount : 0;
    const timeText = `${String(r.int(7, 21)).padStart(2, '0')}:${String(r.pick([0, 5, 15, 30, 45])).padStart(2, '0')}`;
    const hasError = inflow === 0;
    if (hasError) errorCount++;
    grid.push([
      dateCell(day),
      timeCell(timeText, 'h:mm'),
      textCell(description),
      moneyCell(inflow, '"Rp" #,##0'),
      moneyCell(outflow, '"Rp" #,##0'),
      // Outflow / inflow: an inflow of 0 gives #DIV/0!
      hasError ? errorCell('#DIV/0!') : percentCell(Math.round((outflow / inflow) * 100) / 100),
    ]);
  }
  const ws = buildSheet(grid);
  writeBook('xls-legacy-cash.xls', 'biff8', [{ name: 'Kas', ws }]);

  writeExpected('xls-legacy-cash.xls', {
    version: 1,
    file: 'xls-legacy-cash.xls',
    kind: 'xls',
    pattern:
      'Old .xls format (BIFF8): date, time h:mm, rupiah, percent, and #DIV/0! error cells that must become null with style error',
    notes: [`Number of error cells: ${errorCount}`],
    reading: { sheets: [expectedSheet('Kas', 0, false, grid)] },
    detection: {
      main_sheet: 'Kas',
      header_row: 1,
      header_row_count: 1,
      data_row_count: 150,
      columns: [
        { source_column: 'A', original_name: 'Tanggal', type: 'date' },
        {
          source_column: 'B',
          original_name: 'Jam',
          type: 'text',
          note: 'There is no time type in the contract, the value is HH:MM',
        },
        { source_column: 'C', original_name: 'Keterangan', type: 'text' },
        { source_column: 'D', original_name: 'Masuk', type: 'rupiah' },
        { source_column: 'E', original_name: 'Keluar', type: 'rupiah' },
        { source_column: 'F', original_name: 'Persen Keluar', type: 'percent' },
      ],
      discarded: [],
    },
  });
}

// ---------------------------------------------------------------------------------------------
// 5. Many sheets, one or more hidden

function workbookManySheets() {
  const r = random(20261205);
  const staff = Array.from({ length: 8 }, () => personName(r));
  const unique = [...new Set(staff)];

  // Attendance
  const attendance: Grid = [['Nama', 'Tanggal', 'Jam Masuk', 'Jam Pulang', 'Status'].map(textCell)];
  const presentPer = new Map<string, number>();
  let rowCount = 0;
  for (let dayIndex = 0; dayIndex < 20; dayIndex++) {
    const day = addDays('2026-11-02', dayIndex + Math.floor(dayIndex / 5) * 2);
    for (const name of unique) {
      const status = r.pick(['Hadir', 'Hadir', 'Hadir', 'Hadir', 'Hadir', 'Izin', 'Sakit']);
      rowCount++;
      const present = status === 'Hadir';
      if (present) presentPer.set(name, (presentPer.get(name) ?? 0) + 1);
      const checkIn = `0${r.int(7, 8)}:${String(r.int(0, 59)).padStart(2, '0')}`;
      const checkOut = `${r.int(16, 18)}:${String(r.int(0, 59)).padStart(2, '0')}`;
      attendance.push([
        textCell(name),
        dateCell(day, 'dd/mm/yyyy'),
        present ? timeCell(checkIn) : null,
        present ? timeCell(checkOut) : null,
        textCell(status),
      ]);
    }
  }

  // Summary
  const summary: Grid = [];
  const mergesSummary: Merge[] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
  summary.push([textCell('Ringkasan Absensi November 2026'), null, null]);
  summary.push([null, null, null]);
  summary.push(['Nama', 'Hari Hadir', 'Kehadiran'].map(textCell));
  for (const name of unique) {
    const row = summary.length + 1;
    const present = presentPer.get(name) ?? 0;
    summary.push([
      textCell(name),
      withFormula(numCell(present), `COUNTIFS(Absensi!A:A,A${row},Absensi!E:E,"Hadir")`),
      withFormula(percentCell(Math.round((present / 20) * 100) / 100), `B${row}/20`),
    ]);
  }

  // Hidden sheets: last month's leftover recap and a note
  const oldRecap: Grid = [['Nama', 'Bulan', 'Hari Hadir'].map(textCell)];
  for (const name of unique.slice(0, 5))
    oldRecap.push([textCell(name), textCell('Oktober 2026'), numCell(r.int(15, 22))]);
  const ownerNote: Grid = [
    [textCell('Catatan pribadi pemilik')],
    [textCell('Jangan dibagikan ke karyawan')],
  ];

  writeBook('workbook-many-sheets.xlsx', 'xlsx', [
    { name: 'Ringkasan', ws: buildSheet(summary, mergesSummary) },
    { name: 'Absensi', ws: buildSheet(attendance) },
    { name: 'Rekap Lama', ws: buildSheet(oldRecap), hidden: true },
    { name: 'Catatan', ws: buildSheet(ownerNote), hidden: true },
  ]);

  writeExpected('workbook-many-sheets.xlsx', {
    version: 1,
    file: 'workbook-many-sheets.xlsx',
    kind: 'xlsx',
    pattern:
      'Four sheets: a summary with a merged title and cross-sheet formulas, attendance with HH:MM times and empty time cells on leave or sick days, two hidden sheets',
    notes: [
      'Hidden sheets are still returned with hidden set to true',
      'The table used by detection is Absensi, not the first sheet',
    ],
    reading: {
      sheets: [
        expectedSheet('Ringkasan', 0, false, summary, mergesSummary),
        expectedSheet('Absensi', 1, false, attendance),
        expectedSheet('Rekap Lama', 2, true, oldRecap),
        expectedSheet('Catatan', 3, true, ownerNote),
      ],
    },
    detection: {
      main_sheet: 'Absensi',
      header_row: 1,
      header_row_count: 1,
      data_row_count: rowCount,
      columns: [
        { source_column: 'A', original_name: 'Nama', type: 'text' },
        { source_column: 'B', original_name: 'Tanggal', type: 'date' },
        { source_column: 'C', original_name: 'Jam Masuk', type: 'text' },
        { source_column: 'D', original_name: 'Jam Pulang', type: 'text' },
        { source_column: 'E', original_name: 'Status', type: 'text' },
      ],
      discarded: [],
    },
  });
}

mkdirSync(FOLDER, { recursive: true });
cleanSales();
reportTitleSubtotal();
csvSemicolon();
xlsLegacyCash();
workbookManySheets();
console.log(`Fixtures written to ${FOLDER}`);
