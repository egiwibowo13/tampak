import type { CellValue, ColumnType } from './contracts/base';
import type { TextFormat } from './contracts/detection';

/** Indonesian and English month names, by their first three letters plus the odd ones out. */
const MONTHS: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  pebruari: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  ags: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  nopember: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};
/** `22 Nov 2026`, `22-Nov-26`, `Nov 2026`. */
const NAMED_DATE = /^(?:(\d{1,2})[\s\-/]+)?([a-z]+)\.?[\s\-/]+(\d{4}|\d{2})$/i;

const DATE_PATTERN = /^(\d{1,4})[/\-. ](\d{1,2})[/\-. ](\d{2,4})$/;

/** A real calendar date as `YYYY-MM-DD`, otherwise `null`. */
function toDate(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day)
    return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDate(text: string, order: TextFormat['date_order']): string | null {
  const named = NAMED_DATE.exec(text.trim());
  if (named) {
    const [, day, name = '', year = ''] = named;
    const month = MONTHS[name.toLowerCase()];
    // Without a day the month counts as its first day (plan 2.2 item 14).
    if (!month || (!day && year.length !== 4)) return null;
    return toDate(year.length === 2 ? 2000 + Number(year) : Number(year), month, Number(day ?? 1));
  }
  const match = DATE_PATTERN.exec(text.trim());
  if (!match) return null;
  const [, first = '', second = '', third = ''] = match;
  // Year first, as in `2026-11-22`, has only one reading.
  if (first.length === 4) return toDate(Number(first), Number(second), Number(third));
  if (first.length > 2 || third.length === 3) return null;
  const year = third.length === 2 ? 2000 + Number(third) : Number(third);
  return order === 'day_first'
    ? toDate(year, Number(second), Number(first))
    : toDate(year, Number(first), Number(second));
}

function parseNumber(text: string, decimal: TextFormat['decimal']): number | null {
  let s = text.trim().replace(/\s/g, '');
  const bracketed = /^\((.*)\)$/.exec(s);
  if (bracketed) s = bracketed[1] as string;
  s = s
    .replace(/^([+-]?)(rp\.?|idr)/i, '$1')
    .replace(/^(rp\.?|idr)([+-])/i, '$2')
    .replace(/,-$/, '');
  const thousands = decimal === ',' ? '\\.' : ',';
  const point = decimal === ',' ? ',' : '\\.';
  // Grouped digits must come in threes, so `1.5` is not read as 15 when the dot groups thousands.
  const shape = new RegExp(`^[+-]?(\\d{1,3}(${thousands}\\d{3})+|\\d+)(${point}\\d+)?$`);
  if (!shape.test(s)) return null;
  const n = Number(s.replace(new RegExp(thousands, 'g'), '').replace(decimal, '.'));
  if (!Number.isFinite(n)) return null;
  return bracketed ? -Math.abs(n) : n;
}

/**
 * One raw cell to the value of its column type. `null` means empty or unreadable. Percentages are
 * fractions and dates are `YYYY-MM-DD`.
 */
export function convertValue(value: CellValue, type: ColumnType, format: TextFormat): CellValue {
  if (value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;

  switch (type) {
    case 'text':
      return String(value);
    case 'date':
      return typeof value === 'string' ? parseDate(value, format.date_order) : null;
    case 'number':
    case 'rupiah':
      if (typeof value === 'number') return value;
      return typeof value === 'string' ? parseNumber(value, format.decimal) : null;
    case 'percent': {
      if (typeof value === 'number') return value;
      if (typeof value !== 'string') return null;
      const text = value.trim();
      const hasSign = text.endsWith('%');
      const n = parseNumber(hasSign ? text.slice(0, -1) : text, format.decimal);
      return n === null || !hasSign ? n : n / 100;
    }
  }
}
