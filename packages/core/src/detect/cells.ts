/** What one cell looks like, before a column type is chosen. */
import type { CellValue } from '../contracts/base';
import type { CellStyle, TextFormat } from '../contracts/detection';
import { convertValue } from '../convert';

export type CellKind = 'empty' | 'date' | 'rupiah' | 'percent' | 'number' | 'code' | 'text';

const ANY_ORDER = [
  { decimal: ',', date_order: 'day_first' },
  { decimal: ',', date_order: 'month_first' },
] as const;

export const isBlank = (v: CellValue | undefined): v is null | undefined | '' =>
  v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

/** Digits that name something (phone, NIK, product code): a leading zero or a very long run. */
const isCode = (text: string) => /^0\d+$/.test(text) || /^\d{12,}$/.test(text);

export function cellKind(value: CellValue, style: CellStyle | null): CellKind {
  if (isBlank(value)) return 'empty';
  if (typeof value === 'number') {
    if (style === 'currency') return 'rupiah';
    if (style === 'percent') return 'percent';
    return 'number';
  }
  if (typeof value === 'boolean') return 'text';
  if (style === 'date') return 'date';
  const text = value.trim();
  if (isCode(text)) return 'code';
  if (ANY_ORDER.some((f) => convertValue(text, 'date', f) !== null)) return 'date';
  const isNumber =
    convertValue(text, 'number', { decimal: ',', date_order: 'day_first' }) !== null ||
    convertValue(text, 'number', { decimal: '.', date_order: 'day_first' }) !== null;
  if (/^[+-]?\(?\s*(rp\.?|idr)/i.test(text)) return isNumber ? 'rupiah' : 'text';
  if (text.endsWith('%')) {
    return convertValue(text, 'percent', { decimal: ',', date_order: 'day_first' }) !== null ||
      convertValue(text, 'percent', { decimal: '.', date_order: 'day_first' }) !== null
      ? 'percent'
      : 'text';
  }
  return isNumber ? 'number' : 'text';
}

/**
 * The text format of a whole column (RI 7.2). Indonesian wins unless some cell can only be read the
 * other way.
 */
export function textFormat(values: CellValue[]): { format: TextFormat; ambiguousDate: boolean } {
  let comma = 0;
  let dot = 0;
  let dayFirst = 0;
  let monthFirst = 0;
  let unclear = 0;
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const text = value
      .replace(/^\s*[+-]?\(?\s*(rp\.?|idr)/i, '')
      .replace(/[%)]|,-$/g, '')
      .trim();
    if (/^\d{1,3}(\.\d{3})*,\d+$/.test(text) || /^\d+,\d{1,2}$/.test(text)) comma++;
    else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(text) || /^\d+\.(\d{1,2}|\d{4,})$/.test(text)) dot++;
    const date = /^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{2}|\d{4})$/.exec(value.trim());
    if (!date) continue;
    const first = Number(date[1]);
    const second = Number(date[2]);
    if (first > 12) dayFirst++;
    else if (second > 12) monthFirst++;
    else unclear++;
  }
  return {
    format: {
      decimal: dot > comma ? '.' : ',',
      date_order: monthFirst > dayFirst ? 'month_first' : 'day_first',
    },
    ambiguousDate: unclear > 0 && dayFirst === 0 && monthFirst === 0,
  };
}
