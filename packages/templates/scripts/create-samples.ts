// Creates a tidy sample file for every template and a messy version of it as a test fixture:
//
//   node packages/templates/scripts/create-samples.ts
//
// A fixed seed gives the same data every time. All people and businesses are made up. The expected
// numbers are computed here from the data, not by reading the files back.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLES = join(HERE, '..', 'samples');
const FIXTURES = join(HERE, '..', '..', '..', 'fixtures');

function random(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T,
    /** The first items are picked far more often, as with best sellers. */
    skewed: <T>(list: readonly T[]): T => list[Math.floor(next() * next() * list.length)] as T,
  };
}
type Random = ReturnType<typeof random>;

type Kind = 'date' | 'month' | 'money' | 'number' | 'text';
type Column = { name: string; kind: Kind; group?: string };
type Value = string | number | Date | null;
type Data = { columns: Column[]; rows: Value[][] };

/** October and November 2026, so that a period can be compared with the one before. */
const DAYS = Array.from({ length: 61 }, (_, i) => new Date(Date.UTC(2026, 9, 1 + i)));
const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;

const serial = (d: Date) => (d.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000;
const time = (r: Random, from: number, to: number) =>
  `${String(r.int(from, to)).padStart(2, '0')}:${String(r.int(0, 59)).padStart(2, '0')}`;

const PRODUCTS = [
  ['Beras 5 kg', 'Sembako', 68000],
  ['Minyak Goreng 2 L', 'Sembako', 38000],
  ['Gula Pasir 1 kg', 'Sembako', 17000],
  ['Kopi Susu 1 L', 'Minuman', 24000],
  ['Teh Celup', 'Minuman', 9500],
  ['Susu UHT', 'Minuman', 7500],
  ['Sabun Mandi', 'Perawatan Diri', 5500],
  ['Pasta Gigi', 'Perawatan Diri', 12500],
  ['Detergen 800 g', 'Kebersihan', 21000],
  ['Total Care Shampoo', 'Perawatan Diri', 26000],
] as const;
const PEOPLE = [
  'Ani Lestari',
  'Budi Santoso',
  'Citra Dewi',
  'Dimas Kusuma',
  'Eka Putri',
  'Fajar Hartono',
  'Gita Rahman',
  'Hadi Nugroho',
  'Intan Permata',
  'Joko Susilo',
  'Kartika Sari',
  'Lukman Hakim',
];

const BUILDERS: Record<string, (r: Random) => Data> = {
  'daily-sales': (r) => ({
    columns: [
      { name: 'Tanggal', kind: 'date' },
      { name: 'Produk', kind: 'text' },
      { name: 'Kategori', kind: 'text' },
      { name: 'Qty', kind: 'number' },
      { name: 'Harga', kind: 'money' },
      { name: 'Total', kind: 'money' },
      { name: 'Pelanggan', kind: 'text' },
    ],
    rows: DAYS.flatMap((day) =>
      Array.from({ length: r.int(8, 14) + (isWeekend(day) ? 6 : 0) }, () => {
        const [product, category, price] = r.skewed(PRODUCTS);
        const qty = r.int(1, 8);
        return [day, product, category, qty, price, qty * price, r.pick(PEOPLE)];
      }),
    ),
  }),
  'branch-sales': (r) => ({
    columns: [
      { name: 'Tanggal', kind: 'date' },
      { name: 'Cabang', kind: 'text' },
      { name: 'Omzet', kind: 'money' },
      { name: 'Target', kind: 'money' },
    ],
    rows: DAYS.flatMap((day) =>
      [
        'Solo',
        'Tegal',
        'Madiun',
        'Kediri',
        'Purwokerto',
        'Salatiga',
        'Klaten',
        'Kudus',
        'Pati',
      ].map((branch, i) => [day, branch, r.int(20, 90 - i * 5) * 100_000, (60 - i * 3) * 100_000]),
    ),
  }),
  'warehouse-stock': (r) => ({
    columns: [
      { name: 'Kode', kind: 'text' },
      { name: 'Barang', kind: 'text' },
      { name: 'Lokasi', kind: 'text' },
      { name: 'Stok', kind: 'number' },
      { name: 'Minimum', kind: 'number' },
      { name: 'Satuan', kind: 'text' },
    ],
    rows: Array.from({ length: 640 }, (_, i) => [
      `BRG-${String(i + 1).padStart(4, '0')}`,
      `${r.pick(PRODUCTS)[0]} varian ${r.int(1, 90)}`,
      r.skewed(['Gudang Depan', 'Gudang Belakang', 'Rak Toko', 'Gudang Cabang']),
      r.int(0, 200),
      r.pick([10, 20, 30]),
      r.pick(['pcs', 'dus', 'karung']),
    ]),
  }),
  'stock-in-out': (r) => ({
    columns: [
      { name: 'Tanggal', kind: 'date' },
      { name: 'Barang', kind: 'text' },
      { name: 'Masuk', kind: 'number', group: 'Barang' },
      { name: 'Keluar', kind: 'number', group: 'Barang' },
      { name: 'Keterangan', kind: 'text' },
    ],
    rows: DAYS.flatMap((day) =>
      Array.from({ length: r.int(10, 16) }, () => {
        const incoming = r.next() < 0.3;
        return [
          day,
          r.skewed(PRODUCTS)[0],
          incoming ? r.int(10, 80) : 0,
          incoming ? 0 : r.int(1, 25),
          incoming ? 'Kiriman pemasok' : 'Penjualan',
        ];
      }),
    ),
  }),
  'cash-flow': (r) => ({
    columns: [
      { name: 'Tanggal', kind: 'date' },
      { name: 'Keterangan', kind: 'text' },
      { name: 'Kategori', kind: 'text' },
      { name: 'Masuk', kind: 'money' },
      { name: 'Keluar', kind: 'money' },
    ],
    rows: DAYS.flatMap((day) =>
      Array.from({ length: r.int(7, 12) }, () => {
        const [description, category, incoming] = r.pick([
          ['Penjualan tunai', 'Penjualan', true],
          ['Penjualan QRIS', 'Penjualan', true],
          ['Beli bahan baku', 'Bahan', false],
          ['Bayar listrik', 'Operasional', false],
          ['Ongkos kirim', 'Operasional', false],
          ['Gaji harian', 'Gaji', false],
        ] as const);
        const amount = r.int(20, incoming ? 2000 : 900) * 1000;
        return [day, description, category, incoming ? amount : 0, incoming ? 0 : amount];
      }),
    ),
  }),
  attendance: (r) => ({
    columns: [
      { name: 'Tanggal', kind: 'date' },
      { name: 'Nama', kind: 'text' },
      { name: 'Masuk', kind: 'text', group: 'Jam' },
      { name: 'Pulang', kind: 'text', group: 'Jam' },
      { name: 'Status', kind: 'text' },
    ],
    rows: DAYS.filter((d) => d.getUTCDay() !== 0).flatMap((day) =>
      PEOPLE.map((name) => {
        const roll = r.next();
        const status =
          roll < 0.88
            ? r.pick(['Hadir', 'hadir', 'H'])
            : roll < 0.93
              ? 'Izin'
              : roll < 0.98
                ? 'Sakit'
                : 'Alpa';
        const present = roll < 0.88;
        return [
          day,
          name,
          present ? time(r, 7, 8) : null,
          present ? time(r, 16, 17) : null,
          status,
        ];
      }),
    ),
  }),
  'menu-sales': (r) => ({
    columns: [
      { name: 'Tanggal', kind: 'date' },
      { name: 'Jam', kind: 'text' },
      { name: 'Menu', kind: 'text' },
      { name: 'Kategori', kind: 'text' },
      { name: 'Jumlah', kind: 'number' },
      { name: 'Total', kind: 'money' },
    ],
    rows: DAYS.flatMap((day) =>
      Array.from({ length: r.int(14, 22) + (isWeekend(day) ? 8 : 0) }, () => {
        const [menu, category, price] = r.skewed([
          ['Nasi Goreng', 'Makanan', 18000],
          ['Mie Ayam', 'Makanan', 15000],
          ['Es Teh', 'Minuman', 5000],
          ['Ayam Geprek', 'Makanan', 20000],
          ['Kopi Susu', 'Minuman', 12000],
          ['Pisang Goreng', 'Camilan', 10000],
        ] as const);
        const qty = r.int(1, 5);
        return [day, time(r, 9, 21), menu, category, qty, qty * price];
      }),
    ),
  }),
  'tuition-payments': (r) => ({
    columns: [
      { name: 'Bulan', kind: 'month' },
      { name: 'Nama', kind: 'text' },
      { name: 'Kelas', kind: 'text' },
      { name: 'Nominal', kind: 'money' },
      { name: 'Status', kind: 'text' },
    ],
    rows: [7, 8, 9, 10].flatMap((month) =>
      Array.from({ length: 180 }, (_, i) => {
        const grade = 7 + (i % 3);
        return [
          new Date(Date.UTC(2026, month, 1)),
          `${PEOPLE[i % PEOPLE.length]} ${i + 1}`,
          `${grade}${'ABC'[i % 2]}`,
          150_000 + (grade - 7) * 25_000,
          r.next() < (month === 10 ? 0.6 : 0.9)
            ? r.pick(['Lunas', 'lunas'])
            : r.pick(['Belum', 'belum lunas']),
        ];
      }),
    ),
  }),
};

const RUPIAH = '"Rp" #,##0';

function cell(value: Value, kind: Kind): XLSX.CellObject | undefined {
  if (value === null) return undefined;
  if (value instanceof Date)
    return { t: 'n', v: serial(value), z: kind === 'month' ? 'mmm yyyy' : 'dd/mm/yyyy' };
  if (typeof value === 'number') return { t: 'n', v: value, z: kind === 'money' ? RUPIAH : '0' };
  return { t: 's', v: value };
}

function write(file: string, grid: (XLSX.CellObject | undefined)[][], merges: XLSX.Range[]) {
  const sheet: XLSX.WorkSheet = {};
  let width = 1;
  grid.forEach((row, r) => {
    width = Math.max(width, row.length);
    row.forEach((c, i) => {
      if (c) sheet[XLSX.utils.encode_cell({ r, c: i })] = c;
    });
  });
  sheet['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: grid.length - 1, c: width - 1 },
  });
  sheet['!merges'] = merges;
  sheet['!cols'] = Array.from({ length: width }, () => ({ wch: 18 }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Data');
  writeFileSync(file, XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true }));
}

const header = (names: string[]) => names.map((v): XLSX.CellObject => ({ t: 's', v }));

function tidy(id: string, data: Data) {
  const grid = [
    header(data.columns.map((c) => (c.group ? `${c.group} ${c.name}` : c.name))),
    ...data.rows.map((row) => row.map((v, i) => cell(v, (data.columns[i] as Column).kind))),
  ];
  write(join(SAMPLES, `${id}.xlsx`), grid, []);
}

/** A report as people make it: titles, a stacked header, subtotals, blank lines, and a note. */
function messy(id: string, data: Data) {
  const { columns, rows } = data;
  const width = columns.length;
  const stacked = columns.some((c) => c.group);
  const grid: (XLSX.CellObject | undefined)[][] = [
    header(['LAPORAN BULANAN']),
    header(['Usaha Maju Bersama, data rekaan']),
    [],
  ];
  const merges: XLSX.Range[] = [0, 1].map((r) => ({ s: { r, c: 0 }, e: { r, c: width - 1 } }));
  if (stacked) {
    const top = grid.length;
    grid.push(
      columns.map((c, i) =>
        c.group && columns[i - 1]?.group === c.group ? undefined : { t: 's', v: c.group ?? c.name },
      ),
    );
    grid.push(columns.map((c) => (c.group ? { t: 's', v: c.name } : undefined)));
    columns.forEach((c, i) => {
      if (!c.group) merges.push({ s: { r: top, c: i }, e: { r: top + 1, c: i } });
      else if (columns[i - 1]?.group !== c.group) {
        const last = columns.findLastIndex((other) => other.group === c.group);
        merges.push({ s: { r: top, c: i }, e: { r: top, c: last } });
      }
    });
  } else grid.push(header(columns.map((c) => c.name)));
  const headerRow = grid.length;

  const sums = columns.map(() => 0);
  const part = columns.map(() => 0);
  const totalRow = (label: string, values: number[]) =>
    columns.map((c, i): XLSX.CellObject | undefined =>
      i === 0
        ? { t: 's', v: label }
        : c.kind === 'money' || c.kind === 'number'
          ? cell(values[i] as number, c.kind)
          : undefined,
    );
  const block = Math.ceil(rows.length / 5);
  rows.forEach((row, n) => {
    grid.push(row.map((v, i) => cell(v, (columns[i] as Column).kind)));
    row.forEach((v, i) => {
      if (typeof v !== 'number') return;
      sums[i] = (sums[i] as number) + v;
      part[i] = (part[i] as number) + v;
    });
    if ((n + 1) % block === 0 || n === rows.length - 1) {
      grid.push(totalRow('Subtotal', part), []);
      part.fill(0);
    }
  });
  grid.push(totalRow('TOTAL', sums), [], header(['Catatan: angka di atas adalah data rekaan']));
  write(join(FIXTURES, `${id}-messy.xlsx`), grid, merges);

  const expected = {
    template: id,
    header_row: headerRow,
    rows: rows.length,
    sums: Object.fromEntries(
      columns.flatMap((c, i) =>
        c.kind === 'money' || c.kind === 'number'
          ? [[c.group ? `${c.group} ${c.name}` : c.name, sums[i]]]
          : [],
      ),
    ),
  };
  writeFileSync(
    join(FIXTURES, `${id}-messy.totals.json`),
    `${JSON.stringify(expected, null, 2)}\n`,
  );
}

Object.entries(BUILDERS).forEach(([id, build], i) => {
  const data = build(random(1000 + i));
  tidy(id, data);
  messy(id, data);
  console.log(`${id}: ${data.rows.length} rows`);
});
