import { describe, expect, it } from 'vitest';
import {
  AppError,
  columnIdSchema,
  filterSchema,
  measureSchema,
  readAppError,
  templateSchema,
  usedKeys,
  widgetResultSchema,
  widgetSpecSchema,
} from './index.ts';

const kpi = {
  version: 1,
  kind: 'kpi',
  title: 'Omzet',
  sheet_id: 's1',
  measures: [{ agg: 'sum', column: 'c_total' }],
};

describe('column id', () => {
  it.each(['c_1', 'c_total', 'c_0f9a'])('accepts %s', (id) => {
    expect(columnIdSchema.safeParse(id).success).toBe(true);
  });
  it.each(['total', 'c_', 'c_a"b', 'c_a b', 'c_A', 'c_1; drop table x'])('rejects %s', (id) => {
    expect(columnIdSchema.safeParse(id).success).toBe(false);
  });
});

describe('filter', () => {
  it.each([
    { column: 'c_1', op: 'in', values: ['Jakarta'] },
    { column: 'c_1', op: 'between', from: '2026-11-01', to: '2026-11-30' },
    { column: 'c_1', op: 'lte', value: 10 },
    { column: 'c_1', op: 'lte', other_column: 'c_2' },
  ])('accepts $op', (f) => {
    expect(filterSchema.parse(f)).toEqual(f);
  });
  it('rejects two comparison targets and an empty list', () => {
    expect(
      filterSchema.safeParse({ column: 'c_1', op: 'lte', value: 1, other_column: 'c_2' }).success,
    ).toBe(false);
    expect(filterSchema.safeParse({ column: 'c_1', op: 'in', values: [] }).success).toBe(false);
  });
});

describe('measure', () => {
  it('accepts a one level ratio, rejects a nested one', () => {
    const base = { agg: 'count' };
    const ratio = { agg: 'ratio', a: base, b: base };
    expect(measureSchema.safeParse(ratio).success).toBe(true);
    expect(measureSchema.safeParse({ agg: 'ratio', a: ratio, b: base }).success).toBe(false);
  });
});

describe('WidgetSpec', () => {
  it('accepts a kpi and keeps its content', () => {
    expect(widgetSpecSchema.parse(kpi)).toEqual(kpi);
  });
  it.each([
    ['a phase 3 kind', { ...kpi, kind: 'heatmap' }],
    ['unknown fields such as sql', { ...kpi, sql: 'select 1' }],
    ['a kpi with two measures', { ...kpi, measures: [...kpi.measures, ...kpi.measures] }],
    ['a kpi without measures', { ...kpi, measures: [] }],
    ['compare without a time column', { ...kpi, compare: 'previous_period' }],
    ['a line without x', { ...kpi, kind: 'line' }],
    ['a table with measures', { ...kpi, kind: 'table' }],
    ['limit 0', { ...kpi, limit: 0 }],
    [
      'group_by with two measures',
      {
        ...kpi,
        kind: 'bar',
        x: 'c_1',
        group_by: 'c_2',
        measures: [...kpi.measures, ...kpi.measures],
      },
    ],
  ])('rejects %s', (_name, spec) => {
    expect(widgetSpecSchema.safeParse(spec).success).toBe(false);
  });
});

describe('template', () => {
  const template = {
    id: 'stok-gudang',
    version: 1,
    name: 'Stok gudang',
    industry: 'Stok',
    description: 'Barang yang hampir habis.',
    columns: [
      { key: 'stock', name: 'Stok', type: 'number', role: 'value', required: true },
      { key: 'minimum', name: 'Minimum', type: 'number', role: 'value', required: false },
    ],
    dashboard: {
      pages: [
        {
          title: 'Ringkasan',
          widgets: [
            {
              version: 1,
              kind: 'kpi',
              title: 'Stok menipis',
              measures: [
                {
                  agg: 'count',
                  filters: [{ column: 'stock', op: 'lte', other_column: 'minimum' }],
                },
              ],
              fallback: {
                version: 1,
                kind: 'kpi',
                title: 'Total stok',
                measures: [{ agg: 'sum', column: 'stock' }],
              },
            },
          ],
        },
      ],
    },
  };

  it('accepts a template with a fallback', () => {
    expect(templateSchema.safeParse(template).error).toBeUndefined();
  });
  it('finds the compared column inside a measure filter', () => {
    const t = templateSchema.parse(template);
    const w = t.dashboard.pages[0]?.widgets[0];
    expect(w && usedKeys(w)).toEqual(['stock', 'minimum']);
  });
  it('rejects a widget that uses a column outside the template', () => {
    const broken = { ...template, columns: [template.columns[0]] };
    expect(templateSchema.safeParse(broken).error?.issues[0]?.message).toContain('minimum');
  });
  it('rejects duplicate keys', () => {
    const duplicate = { ...template, columns: [...template.columns, template.columns[0]] };
    expect(templateSchema.safeParse(duplicate).success).toBe(false);
  });
});

describe('WidgetResult', () => {
  it('accepts null as no data', () => {
    const result = { shape: 'number', value: null, period: null, comparison: null };
    expect(widgetResultSchema.parse(result)).toEqual(result);
  });
  it('rejects NaN and Infinity', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY])
      expect(
        widgetResultSchema.safeParse({ shape: 'number', value, period: null, comparison: null })
          .success,
      ).toBe(false);
  });
});

describe('errors', () => {
  it('keeps the code across the worker boundary', () => {
    const original = new AppError('file_locked', 'File ini terkunci kata sandi.');
    const copy = Object.assign(new Error(original.message), { name: original.name });
    expect(readAppError(copy)).toEqual({ code: 'file_locked', message: original.message });
  });
  it('ignores other errors', () => {
    expect(readAppError(new Error('x'))).toBeNull();
    expect(readAppError('x')).toBeNull();
  });
});
