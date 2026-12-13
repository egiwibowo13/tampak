import { detectSheet, type RawSheet, widgetSpecSchema } from '@tampak/core';
import { describe, expect, it } from 'vitest';
import {
  assignColumn,
  choiceOf,
  createSheet,
  finalColumns,
  optionOf,
  pagesFor,
  personalTemplate,
  problemOf,
  redetect,
  setRole,
  setType,
  validArea,
} from './checkModel';

function raw(rows: (string | number)[][], name = 'Penjualan'): RawSheet {
  return {
    name,
    index: 0,
    hidden: false,
    cells: rows,
    styles: rows.map((r) => r.map(() => 'general' as const)),
    merges: [],
  };
}

const sales = raw([
  ['Tgl', 'Nama Barang', 'Jml', 'Total'],
  ['01/11/2026', 'Kopi Susu', 14, 980000],
  ['02/11/2026', 'Roti Cokelat', 22, 330000],
  ['03/11/2026', 'Teh Melati', 9, 270000],
]);

const load = (source = sales) => createSheet(source, detectSheet(source), [], 'toko');

describe('check screen choices', () => {
  it('suggests the matching template and builds widgets that the server accepts', () => {
    const sheet = load();
    expect(sheet.tab).toBe('template');
    expect(optionOf(sheet).template.id).toBe('daily-sales');
    expect(problemOf(sheet)).toBeNull();
    const [page] = pagesFor(sheet, 'sheet-1');
    expect(page?.title).toBe('Penjualan');
    expect(widgetSpecSchema.array().safeParse(page?.widgets).success).toBe(true);
    expect(page?.widgets.map((w) => w.title)).toContain('Omzet');
  });

  it('moves a template column to the newly picked Excel column', () => {
    const sheet = load();
    const [, product, quantity] = sheet.table.columns;
    const moved = assignColumn(sheet, quantity?.id ?? '', 'key:product');
    expect(choiceOf(moved, quantity?.id ?? '')).toBe('key:product');
    expect(choiceOf(moved, product?.id ?? '')).toBe('extra');
  });

  it('blocks when a required template column has no Excel column', () => {
    const sheet = load();
    const total = sheet.table.columns[3];
    const ignored = assignColumn(sheet, total?.id ?? '', 'ignore');
    expect(problemOf(ignored)).toContain('Total');
    expect(finalColumns(ignored)[3]?.role).toBe('ignore');
    expect(finalColumns(ignored)[3]?.aggregation).toBeUndefined();
  });

  it('keeps type, role, and aggregation consistent', () => {
    const column = load().table.columns[1];
    if (!column) throw new Error('no column');
    expect(setRole(column, 'value')).toMatchObject({ type: 'number', aggregation: 'sum' });
    expect(setType(setRole(column, 'value'), 'text').role).toBe('category');
    expect(setRole(column, 'category').aggregation).toBeUndefined();
  });

  it('uses a saved structure for the next file with the same columns', () => {
    const first = { ...load(), tab: 'custom' as const, templateName: 'Laporan toko' };
    first.columns = first.columns.map((c, i) => (i === 1 ? { ...c, display_name: 'Menu' } : c));
    const saved = personalTemplate(first);

    const next = createSheet(sales, detectSheet(sales), [saved], 'toko');
    expect(optionOf(next)).toMatchObject({ personal: true, template: { name: 'Laporan toko' } });
    expect(next.tab).toBe('template');
    expect(problemOf(next)).toBeNull();
    expect(pagesFor(next, 's')[0]?.widgets).toEqual(pagesFor(first, 's')[0]?.widgets);
  });

  it('reads the table again with another header row', () => {
    const source = raw([['Laporan'], ...(sales.cells as (string | number)[][])]);
    const sheet = load(source);
    const next = redetect(sheet, { headerRow: 3 }, []);
    expect(next.table.header_row).toBe(3);
    expect(next.table.rows).toHaveLength(2);
  });

  it('only accepts an area written from top left to bottom right', () => {
    expect(validArea(' a4:e320 ')).toBe('A4:E320');
    expect(validArea('E320:A4')).toBeNull();
    expect(validArea('A4')).toBeNull();
  });
});
