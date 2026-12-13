/** The numbers on the charts, computed by the real engine. */
import { expect, type Page, test } from '@playwright/test';
import type { CellValue, ColumnType, DetectionResult, Filter, WidgetSpec } from '@tampak/core';
import type {} from './page/main';

// date, branch, in, out, status
const ROWS: CellValue[][] = [
  ['2026-10-01', 'Solo', 100, 10, 'Hadir'],
  ['2026-10-20', 'Tegal', 300, 30, ' hadir '],
  ['2026-11-01', 'Solo', 200, null, 'Izin'],
  ['2026-11-03', 'Solo', 100, 0, 'H'],
  ['2026-11-13', null, 50, 5, null],
  [null, 'Tegal', 1000, 1, 'Hadir'],
];

const table = (rows: CellValue[][], types: ColumnType[]): DetectionResult => ({
  sheet_name: 'S',
  sheet_index: 0,
  area: 'A1:E7',
  header_row: 1,
  header_row_count: 1,
  columns: types.map((type, i) => ({
    id: `c_${i + 1}`,
    source_column: 'A',
    original_name: `c${i}`,
    display_name: `c${i}`,
    type,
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

const sales = table(ROWS, ['date', 'text', 'rupiah', 'rupiah', 'text']);

const spec = (body: Partial<WidgetSpec> & Pick<WidgetSpec, 'kind'>): WidgetSpec => ({
  version: 1,
  title: 't',
  sheet_id: 'replaced',
  measures: [{ agg: 'sum', column: 'c_3' }],
  ...body,
});

async function ask(page: Page, specs: WidgetSpec[], filters: Filter[] = [], data = sales) {
  await page.goto('/');
  return page.evaluate(([d, s, f]) => window.harness.widgets(d, s, f), [
    data,
    specs,
    filters,
  ] as const);
}

test('single numbers, filters, ratios, and periods', async ({ page }) => {
  const present: Filter = { column: 'c_5', op: 'in', values: ['hadir', 'h'], loose: true };
  const answers = await ask(page, [
    spec({ kind: 'kpi' }),
    spec({ kind: 'kpi', x: 'c_1', compare: 'previous_period' }),
    spec({ kind: 'kpi', x: 'c_1', compare: 'previous_year' }),
    spec({
      kind: 'kpi',
      measures: [
        {
          agg: 'ratio',
          a: { agg: 'count', filters: [present] },
          b: { agg: 'count' },
        },
      ],
    }),
    spec({
      kind: 'kpi',
      measures: [
        {
          agg: 'difference',
          a: { agg: 'sum', column: 'c_3' },
          b: { agg: 'sum', column: 'c_4' },
        },
      ],
    }),
    spec({
      kind: 'kpi',
      measures: [{ agg: 'count', filters: [{ column: 'c_4', op: 'gte', other_column: 'c_3' }] }],
    }),
    spec({
      kind: 'kpi',
      measures: [{ agg: 'ratio', a: { agg: 'count' }, b: { agg: 'sum', column: 'c_4' } }],
      filters: [{ column: 'c_2', op: 'in', values: ["x' OR 1=1 --"] }],
    }),
    spec({ kind: 'table', measures: [] }),
    spec({ kind: 'kpi', measures: [{ agg: 'sum', column: 'c_2' }] }),
    spec({ kind: 'kpi', measures: [{ agg: 'sum', column: 'c_9' }] }),
  ]);
  const november = { from: '2026-11-01', to: '2026-11-13' };
  expect(answers).toEqual([
    { shape: 'number', value: 1750, period: null, comparison: null },
    // October 1 to 13 holds only the 100.
    { shape: 'number', value: 350, period: november, comparison: { value: 100, change: 2.5 } },
    { shape: 'number', value: 350, period: november, comparison: { value: null, change: null } },
    { shape: 'number', value: 4 / 6, period: null, comparison: null },
    { shape: 'number', value: 1704, period: null, comparison: null },
    { shape: 'number', value: 0, period: null, comparison: null },
    // Nothing matches, so there is no data, and the odd text is only a value.
    { shape: 'number', value: null, period: null, comparison: null },
    { shape: 'table', total_rows: 6 },
    'invalid_spec',
    'invalid_spec',
  ]);
});

test('series over time and over categories', async ({ page }) => {
  const answers = await ask(page, [
    spec({ kind: 'line', x: 'c_1', time_unit: 'month' }),
    spec({
      kind: 'bar',
      x: 'c_1',
      time_unit: 'month',
      measures: [
        { agg: 'sum', column: 'c_3' },
        { agg: 'sum', column: 'c_4' },
      ],
    }),
    spec({ kind: 'line', x: 'c_1', time_unit: 'month', group_by: 'c_2' }),
    spec({ kind: 'bar_horizontal', x: 'c_2', limit: 1 }),
    spec({ kind: 'donut', x: 'c_2', limit: 1, measures: [{ agg: 'avg', column: 'c_3' }] }),
    spec({ kind: 'bar', x: 'c_2', sort: 'asc' }),
  ]);
  const months = { time_unit: 'month', has_other: false, categories: ['2026-10-01', '2026-11-01'] };
  expect(answers).toEqual([
    { shape: 'series', ...months, series: [{ name: null, values: [400, 350] }] },
    {
      shape: 'series',
      ...months,
      series: [
        { name: 'c_3', values: [400, 350] },
        { name: 'c_4', values: [40, 5] },
      ],
    },
    {
      shape: 'series',
      ...months,
      series: [
        { name: 'Tegal', values: [300, 0] },
        { name: 'Solo', values: [100, 300] },
        { name: null, values: [0, 50] },
      ],
    },
    {
      shape: 'series',
      categories: ['Tegal'],
      series: [{ name: null, values: [1300] }],
      time_unit: null,
      has_other: false,
    },
    {
      shape: 'series',
      categories: ['Tegal', 'Lainnya'],
      // The rest is averaged over its own four rows, not over averages.
      series: [{ name: null, values: [650, 112.5] }],
      time_unit: null,
      has_other: true,
    },
    {
      shape: 'series',
      categories: [null, 'Solo', 'Tegal'],
      series: [{ name: null, values: [50, 400, 1300] }],
      time_unit: null,
      has_other: false,
    },
  ]);
});

test('a chosen period and a page filter', async ({ page }) => {
  const answers = await ask(
    page,
    [spec({ kind: 'kpi', x: 'c_1', compare: 'previous_period' })],
    [
      { column: 'c_1', op: 'between', from: '2026-11-01', to: '2026-11-30' },
      { column: 'c_2', op: 'in', values: ['Solo'] },
      { column: 'c_8', op: 'in', values: ['another sheet'] },
    ],
  );
  expect(answers).toEqual([
    {
      shape: 'number',
      value: 300,
      period: { from: '2026-11-01', to: '2026-11-30' },
      comparison: { value: 100, change: 2 },
    },
  ]);
});
