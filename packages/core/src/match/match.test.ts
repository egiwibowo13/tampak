import { describe, expect, it } from 'vitest';
import type { ColumnRole, ColumnType } from '../contracts/base';
import type { Column } from '../contracts/detection';
import { type Synonyms, templateSchema } from '../contracts/template';
import { widgetSpecSchema } from '../contracts/widget';
import { fingerprint, matchTemplates } from '.';
import { autoDashboard, bindTemplate } from './dashboard';
import { jaroWinkler } from './similarity';

const column = (
  name: string,
  type: ColumnType,
  position: number,
  role: ColumnRole = type === 'date' ? 'time' : type === 'text' ? 'category' : 'value',
): Column => ({
  id: `c_${position + 1}`,
  source_column: 'A',
  original_name: name,
  display_name: name || 'Kolom A',
  type,
  role,
  text_format: { decimal: ',', date_order: 'day_first' },
  position,
  confidence: 100,
});

const synonyms: Synonyms = {
  date: { tgl: 60 },
  product: { 'nama barang': 60 },
  total: { nilai: 40, omzet: 60 },
};

const template = templateSchema.parse({
  id: 'sales',
  version: 1,
  name: 'Penjualan',
  industry: 'Penjualan',
  description: 'd',
  columns: [
    { key: 'date', name: 'Tanggal', type: 'date', role: 'time', required: true },
    { key: 'product', name: 'Produk', type: 'text', role: 'category', required: true },
    { key: 'total', name: 'Total', type: 'rupiah', role: 'value', required: true },
    {
      key: 'status',
      name: 'Status',
      type: 'text',
      role: 'category',
      required: false,
      known_values: { paid: ['lunas', 'sudah'] },
    },
  ],
  dashboard: {
    pages: [
      {
        title: 'Ringkasan',
        widgets: [
          { version: 1, kind: 'kpi', title: 'Omzet', measures: [{ agg: 'sum', column: 'total' }] },
          {
            version: 1,
            kind: 'kpi',
            title: 'Lunas',
            measures: [
              {
                agg: 'count',
                filters: [{ column: 'status', op: 'in', values: ['paid'] }],
              },
            ],
            fallback: { version: 1, kind: 'kpi', title: 'Transaksi', measures: [{ agg: 'count' }] },
          },
          { version: 1, kind: 'table', title: 'Data', measures: [] },
        ],
      },
    ],
  },
});

describe('matching', () => {
  it('scores names, synonyms, and types', () => {
    const [result] = matchTemplates(
      [
        column('Tgl.', 'date', 0),
        column('Nama Barang', 'text', 1),
        column('Nilai', 'rupiah', 2),
        column('Statuss', 'text', 3),
      ],
      [template],
      synonyms,
    );
    expect(result?.mapping.map((m) => [m.key, m.column_id, m.score, m.status])).toEqual([
      ['date', 'c_1', 90, 'matched'],
      ['product', 'c_2', 90, 'matched'],
      // An ambiguous alias asks for a check.
      ['total', 'c_3', 70, 'needs_review'],
      ['status', 'c_4', 60, 'needs_review'],
    ]);
    expect(result?.recommended).toBe(true);
  });

  it('never accepts a wrong type or uses a column twice', () => {
    const [result] = matchTemplates(
      [column('Tanggal', 'text', 0), column('Total', 'rupiah', 1)],
      [template],
      synonyms,
    );
    expect(result?.mapping.map((m) => m.column_id)).toEqual([null, null, 'c_2', null]);
    expect(result?.recommended).toBe(false);
  });

  it('knows similar names', () => {
    expect(jaroWinkler('martha', 'marhta')).toBeCloseTo(0.961, 3);
    expect(jaroWinkler('total', 'kota')).toBeLessThan(0.85);
  });

  it('gives the same fingerprint for the same layout only', () => {
    const a = [column('Tanggal', 'date', 0), column('Total', 'rupiah', 1)];
    expect(fingerprint('Nov', a)).toBe(fingerprint('nov ', [...a].reverse()));
    expect(fingerprint('Nov', a)).not.toBe(fingerprint('Des', a));
    expect(fingerprint('Nov', a)).toMatch(/^v1-[0-9a-f]{16}$/);
  });
});

describe('bindTemplate', () => {
  const mapping = (status: string | null) => [
    { key: 'total', column_id: 'c_3', score: 90, status: 'matched' as const },
    { key: 'status', column_id: status, score: 90, status: 'matched' as const },
  ];

  it('uses column ids and expands known values', () => {
    const [page] = bindTemplate(template, mapping('c_4'), 'sheet');
    for (const w of page?.widgets ?? []) widgetSpecSchema.parse(w);
    expect(page?.widgets[1]?.measures).toEqual([
      {
        agg: 'count',
        filters: [{ op: 'in', column: 'c_4', values: ['paid', 'lunas', 'sudah'], loose: true }],
      },
    ]);
  });

  it('falls back or leaves out widgets with unmapped columns', () => {
    const titles = bindTemplate(template, mapping(null), 'sheet')[0]?.widgets.map((w) => w.title);
    expect(titles).toEqual(['Omzet', 'Transaksi', 'Data']);
  });
});

describe('autoDashboard', () => {
  it('follows the column roles', () => {
    const widgets = autoDashboard(
      [
        column('Tanggal', 'date', 0),
        column('Cabang', 'text', 1),
        column('Total', 'rupiah', 2),
        column('Kode', 'text', 3, 'key'),
      ],
      'sheet',
    );
    for (const w of widgets) widgetSpecSchema.parse(w);
    expect(widgets.map((w) => `${w.kind} ${w.title}`)).toEqual([
      'kpi Total Total',
      'line Total per bulan',
      'bar Total per Cabang',
      'ranking 10 Cabang teratas',
      'table Data lengkap',
    ]);
  });

  it('still shows something without numbers', () => {
    const widgets = autoDashboard([column('Nama', 'text', 0)], 'sheet');
    expect(widgets.map((w) => w.title)).toEqual([
      'Jumlah baris',
      'Jumlah baris per Nama',
      'Data lengkap',
    ]);
  });
});
