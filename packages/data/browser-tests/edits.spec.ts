/** Edits, compaction, and a new upload, computed by the real engine. */
import { expect, test } from '@playwright/test';
import type { CellValue, ColumnType, DetectionResult, RowEdit, WidgetSpec } from '@tampak/core';
import type {} from './page/main';

const table = (names: string[], types: ColumnType[], rows: CellValue[][]): DetectionResult => ({
  sheet_name: 'S',
  sheet_index: 0,
  area: 'A1:C9',
  header_row: 1,
  header_row_count: 1,
  columns: names.map((name, i) => ({
    id: `c_${i + 1}`,
    source_column: 'ABCDEFG'[i] as string,
    original_name: name,
    display_name: name,
    type: types[i] as ColumnType,
    role: 'category',
    text_format: { decimal: ',', date_order: 'day_first' },
    position: i,
    confidence: 100,
  })),
  rows,
  row_numbers: rows.map((_, i) => i + 2),
  discarded: [],
  issues: [],
  warnings: [],
  confidence: 100,
});

const NAMES = ['Tanggal', 'a"b', 'Total (Rp)'];
const TYPES: ColumnType[] = ['date', 'text', 'rupiah'];
const sales = table(NAMES, TYPES, [
  ['2026-11-01', 'Solo', 100],
  ['2026-11-02', 'Tegal', null],
  ['2026-12-01', null, 300],
]);

/** Keeps `evaluate` arguments typed as a tuple. */
const tuple = <T extends unknown[]>(...values: T): T => values;

let n = 0;
const edit = (
  row_key: string,
  action: RowEdit['action'],
  data: RowEdit['data'],
  second: number,
): RowEdit => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  sheet_id: '33333333-3333-4333-8333-333333333333',
  row_key,
  action,
  data,
  created_at: `2026-12-13T10:00:${String(second).padStart(2, '0')}+00:00`,
});

const spec = (body: Partial<WidgetSpec> & Pick<WidgetSpec, 'kind'>): WidgetSpec => ({
  version: 1,
  title: 't',
  sheet_id: 'replaced',
  measures: [{ agg: 'sum', column: 'c_3' }],
  ...body,
});

const row = (row_id: string, source: string, c_1: CellValue, c_2: CellValue, c_3: CellValue) => ({
  row_id,
  source,
  values: { c_1, c_2, c_3 },
});

test('edits change rows and numbers, and survive compaction unchanged', async ({ page }) => {
  await page.goto('/');
  // Listed newest first on purpose: the engine applies them by time.
  const stored = [
    edit('r2', 'update', { c_3: 150 }, 2),
    edit('r2', 'update', { c_3: 999, c_2: 'Kota "A", 1' }, 1),
    edit('w_1', 'insert', { c_1: '2026-12-05', c_3: 50 }, 3),
    edit('r_gone', 'update', { c_3: 1_000_000 }, 4),
    edit('r3', 'update', { c_3: 250, c_zz: 'no such column' }, 5),
  ];
  const later = [
    edit('r3', 'update', { c_3: null }, 6),
    edit('w_1', 'update', { c_2: 'Bogor' }, 7),
    edit('w_2', 'insert', { c_1: null, c_2: '', c_3: 7 }, 8),
  ];
  const result = await page.evaluate(
    ([d, a, b, s]) => window.harness.edits(d, a, b, s),
    tuple(sales, stored, later, [
      spec({ kind: 'kpi' }),
      spec({ kind: 'bar', x: 'c_1', time_unit: 'month' }),
      spec({ kind: 'table', measures: [] }),
    ]),
  );

  // 150 + 300 (r3 edited to 250) + 50
  expect(result.loaded.table.rows).toEqual([
    row('r2', 'excel', '2026-11-01', 'Kota "A", 1', 150),
    row('r3', 'excel', '2026-11-02', 'Tegal', 250),
    row('r4', 'excel', '2026-12-01', null, 300),
    row('w_1', 'web', '2026-12-05', null, 50),
  ]);
  expect(result.loaded.widgets[0]).toMatchObject({ value: 750 });

  const saved = [
    row('r2', 'excel', '2026-11-01', 'Kota "A", 1', 150),
    row('r3', 'excel', '2026-11-02', 'Tegal', null),
    row('r4', 'excel', '2026-12-01', null, 300),
    row('w_1', 'web', '2026-12-05', 'Bogor', 50),
    row('w_2', 'web', null, null, 7),
  ];
  expect(result.saved.table).toEqual({ total_rows: 5, rows: saved });
  // 150 + 300 + 50 + 7. By month: November 150, December 350.
  expect(result.saved.widgets).toMatchObject([
    { value: 507 },
    { categories: ['2026-11-01', '2026-12-01'], series: [{ values: [150, 350] }] },
    { total_rows: 5 },
  ]);
  expect(result.again).toEqual(result.saved);
  expect(result.merged).toBe(5);
  expect(result.compacted).toEqual(result.saved);
});

test('edits on an empty sheet and on one row', async ({ page }) => {
  await page.goto('/');
  for (const rows of [[], [['2026-01-01', 'x', 5]]]) {
    const result = await page.evaluate(
      ([d, a, s]) => window.harness.edits(d, [], a, s),
      tuple(
        table(NAMES, TYPES, rows),
        [edit('w_1', 'insert', { c_3: 2 }, 1)],
        [spec({ kind: 'kpi' })],
      ),
    );
    expect(result.loaded.widgets[0]).toMatchObject({ value: rows.length ? 5 : null });
    expect(result.saved.table.total_rows).toBe(rows.length + 1);
    expect(result.compacted.widgets[0]).toMatchObject({ value: rows.length ? 7 : 2 });
  }
});

test('a new upload replaces Excel rows and keeps web rows', async ({ page }) => {
  await page.goto('/');
  // Columns in another order, one extra, and one cell that is not a number.
  const next = table(
    ['total (rp)', 'Tanggal', 'Catatan', 'a"b'],
    ['rupiah', 'date', 'text', 'text'],
    [
      ['Rp 1.000', '2027-01-01', 'n', 'Solo'],
      ['abc', '02/01/2027', 'n', null],
    ],
  );
  const result = await page.evaluate(
    ([o, e, p, x]) => window.harness.replace(o, e, p, x),
    tuple(
      sales,
      [edit('r2', 'update', { c_3: 111 }, 1), edit('w_1', 'insert', { c_3: 50 }, 2)],
      [edit('r3', 'update', { c_3: 222 }, 3), edit('w_1', 'update', { c_2: 'Bogor' }, 4)],
      next,
    ),
  );

  expect(result.summary).toEqual({
    row_count: 3,
    kept_web_rows: 1,
    lost_edited_rows: 2,
    ignored_columns: ['Catatan'],
    unreadable_cells: 1,
  });
  expect(
    result.table?.rows.map((r) => ({ ...r, row_id: r.row_id.replace(/_[0-9a-f]{8}$/, '_') })),
  ).toEqual([
    row('r2_', 'excel', '2027-01-01', 'Solo', 1000),
    row('r3_', 'excel', '2027-01-02', null, null),
    row('w_1', 'web', null, 'Bogor', 50),
  ]);
});

test('a new upload with an empty sheet, or without a stored column', async ({ page }) => {
  await page.goto('/');
  const replace = (next: DetectionResult) =>
    page.evaluate(([o, x]) => window.harness.replace(o, [], [], x), tuple(sales, next));

  const empty = await replace(table(NAMES, TYPES, []));
  expect(empty.table).toEqual({ total_rows: 0, rows: [] });

  const missing = await replace(table(['Tanggal'], ['date'], [['2026-01-01']]));
  expect(missing.error).toEqual({
    code: 'invalid_request',
    message:
      'File baru tidak punya kolom a"b, Total (Rp). Samakan nama kolomnya dengan file lama, lalu upload lagi.',
  });
});

test('the data worker passes edits and errors across the thread boundary', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(
    ([d, a, b]) => window.throughWorker(d, a, b),
    tuple(sales, edit('w_1', 'insert', { c_3: 1 }, 1), edit('w_2', 'insert', { c_3: 2 }, 2)),
  );
  expect(result.table.total_rows).toBe(5);
  expect(result).toMatchObject({
    merged: 5,
    kept: 1,
    error: { code: 'version_conflict', message: 'changed' },
  });
});

test('timing with 100 thousand rows and 500 edits', async ({ page }, info) => {
  await page.goto('/');
  const rows = Array.from({ length: 100_000 }, (_, i) => [
    '2026-11-01',
    `Branch ${i % 40}`,
    i * 1000,
  ]);
  const edits = Array.from({ length: 500 }, (_, i) =>
    edit(i < 400 ? `r${i * 100 + 2}` : `w_${i}`, i < 400 ? 'update' : 'insert', { c_3: i }, i % 60),
  );
  const ms = await page.evaluate(
    ([d, e, o]) => window.harness.editTiming(d, e, o),
    tuple(table(NAMES, TYPES, rows), edits, edit('r10', 'update', { c_3: 1 }, 59)),
  );
  process.stdout.write(`${info.project.name}: 100k rows ${JSON.stringify(ms)} (ms)\n`);
});
