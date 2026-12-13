/** Turns query results into the texts and series that the dashboard shows. */
import type { SavedSheet } from '@tampak/api';
import {
  type CellValue,
  type ColumnType,
  formatDate,
  formatNumber,
  formatPercent,
  formatRupiah,
  formatRupiahShort,
  type Measure,
  type WidgetResult,
  type WidgetSpec,
} from '@tampak/core';
import { comparedPeriod, type Period } from '@tampak/data/period';

export type Format = 'rupiah' | 'number' | 'percent';

const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatCell(value: CellValue, type: ColumnType): string {
  if (value === null) return '';
  if (typeof value === 'number') {
    if (type === 'rupiah') return formatRupiah(value);
    if (type === 'percent') return formatPercent(value);
    return formatNumber(value);
  }
  return type === 'date' ? formatDate(String(value)) : String(value);
}

/** A stored value as the text to start editing with, in the form `toEditData` reads back. */
export function editText(value: CellValue, type: ColumnType): string {
  if (value === null) return '';
  if (typeof value === 'number') {
    // `formatNumber` rounds, which would change the value on a save without edits.
    const shown = type === 'percent' ? Number((value * 100).toPrecision(12)) : value;
    return String(shown).replace('.', ',');
  }
  return type === 'date' ? formatDate(String(value)) : String(value);
}

export function formatOf(spec: WidgetSpec, sheet: SavedSheet): Format {
  if (spec.format) return spec.format;
  const measure = spec.measures[0];
  if (!measure) return 'number';
  if (measure.agg === 'ratio') return 'percent';
  const base = 'a' in measure ? measure.a : measure;
  if (base.agg === 'count' || base.agg === 'count_distinct') return 'number';
  const type = sheet.columns.find((c) => c.id === base.column)?.type;
  return type === 'rupiah' || type === 'percent' ? type : 'number';
}

export const formatter =
  (format: Format, short = false) =>
  (value: number | null) => {
    if (format === 'percent') return formatPercent(value);
    if (format === 'number') return formatNumber(value);
    return short ? formatRupiahShort(value) : formatRupiah(value);
  };

const month = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** `November 2026`, `1 sampai 13 November 2026`, or two full dates. */
export function periodName({ from, to }: Period): string {
  if (from.slice(0, 7) === to.slice(0, 7) && from.endsWith('-01')) {
    const last = new Date(Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)), 0));
    return Number(to.slice(8)) === last.getUTCDate()
      ? month(from)
      : `1 sampai ${Number(to.slice(8))} ${month(from)}`;
  }
  return `${formatDate(from)} sampai ${formatDate(to)}`;
}

/** The whole month that starts on `from`, such as `2026-11-01`. */
export function monthRange(from: string): Period {
  const last = new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)), 0));
  return { from, to: last.toISOString().slice(0, 10) };
}

export function trendOf(
  result: Extract<WidgetResult, { shape: 'number' }>,
  compare: WidgetSpec['compare'],
): { text: string; direction: 'up' | 'down' | 'flat' | undefined } | null {
  const { period, comparison } = result;
  if (!period || !comparison || !compare) return null;
  const before = periodName(comparedPeriod(period, compare));
  if (comparison.change === null)
    return { text: `Belum ada data ${before} untuk dibandingkan`, direction: undefined };
  const change = Math.round(comparison.change * 1000) / 1000;
  if (change === 0) return { text: `Sama dengan ${before}`, direction: 'flat' };
  return {
    text: `${change > 0 ? 'Naik' : 'Turun'} ${formatPercent(Math.abs(change))} dari ${before}`,
    direction: change > 0 ? 'up' : 'down',
  };
}

export function categoryName(value: string | null, unit: string | null): string {
  if (value === null) return 'Kosong';
  if (unit === 'month')
    return `${MONTHS[Number(value.slice(5, 7)) - 1]?.slice(0, 3)} ${value.slice(0, 4)}`;
  if (unit === 'year') return value.slice(0, 4);
  if (unit === 'day' || unit === 'week') return `${value.slice(8, 10)}/${value.slice(5, 7)}`;
  return value;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Column names for several measures. The same column twice is told apart by its filter. */
export function seriesNames(
  spec: WidgetSpec,
  result: Extract<WidgetResult, { shape: 'series' }>,
  sheet: SavedSheet,
): string[] {
  if (spec.group_by) return result.series.map((s) => s.name ?? 'Kosong');
  if (spec.measures.length === 1) return [spec.title];
  const columnName = (m: Measure) =>
    'column' in m ? (sheet.columns.find((c) => c.id === m.column)?.display_name ?? '') : 'Jumlah';
  const names = spec.measures.map(columnName);
  return spec.measures.map((m, i) => {
    const name = names[i] as string;
    if (names.filter((n) => n === name).length === 1) return name;
    // Template filters carry the key first, then the spellings used in files.
    const filter = 'filters' in m ? m.filters?.[0] : undefined;
    const value = filter?.op === 'in' ? (filter.values[1] ?? filter.values[0]) : undefined;
    return value ? capitalize(value) : `${name} ${i + 1}`;
  });
}
