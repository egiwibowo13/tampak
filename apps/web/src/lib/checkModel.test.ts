import { detectSheet, type RawSheet, widgetSpecSchema } from '@tampak/core';
import { describe, expect, it } from 'vitest';
import {
  applySuggestions,
  assignColumn,
  choiceOf,
  createSheet,
  finalColumns,
  optionOf,
  pagesFor,
  personalTemplate,
  preferTemplate,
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

  it('opens with the gallery template where the sheet fits it', () => {
    const sheet = load();
    const preferred = preferTemplate({ ...sheet, tab: 'custom' }, 'daily-sales', false);
    expect(preferred.tab).toBe('template');
    expect(preferred.templateId).toBe('daily-sales');
    // Another sheet of the file without any of its columns keeps its own suggestion.
    const other = load(
      raw(
        [
          ['Warna', 'Catatan'],
          ['Merah', 'a'],
          ['Biru', 'b'],
        ],
        'Lain',
      ),
    );
    expect(preferTemplate(other, 'attendance', false)).toBe(other);
    expect(preferTemplate(other, 'attendance', true).templateId).toBe('attendance');
  });

  it('applies an AI suggestion with consistent types and unique names', () => {
    const sheet = load();
    const [date, product, quantity] = sheet.columns;
    const next = applySuggestions(sheet, [
      { id: date?.id as string, type: 'text', role: 'time', display_name: 'Hari' },
      { id: product?.id as string, type: 'text', role: 'category', display_name: 'Menu' },
      { id: quantity?.id as string, type: 'number', role: 'value', display_name: 'menu' },
    ]);
    expect(next.columns.map((c) => c.display_name)).toEqual(['Hari', 'Menu', 'menu 2', 'Total']);
    expect(next.columns[0]).toMatchObject({ type: 'date', role: 'time' });
    expect(next.columns[2]).toMatchObject({ role: 'value', aggregation: 'sum' });
    expect(problemOf({ ...next, tab: 'custom' })).toBeNull();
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
