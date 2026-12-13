/**
 * What a user types into a cell, turned into the `data` of a row edit. Input is read the way values
 * are shown: comma for decimals, day before month.
 */
import { AppError, type CellValue, type Column, convertValue } from '@tampak/core';

const SHOWN_FORMAT = { decimal: ',', date_order: 'day_first' } as const;

const EXAMPLES = {
  number: 'angka, contohnya 1.500',
  rupiah: 'angka, contohnya 1.500',
  percent: 'persen, contohnya 12,5%',
  date: 'tanggal, contohnya 22/11/2026',
  text: 'teks',
} as const;

/**
 * `input` maps column ids to the typed text. Empty text clears the cell. A number is taken as is, so
 * a percentage given as a number must already be a fraction.
 *
 * @throws {AppError} `invalid_request` with the column name when a value cannot be read
 */
export function toEditData(
  columns: Column[],
  input: Record<string, string | number | null>,
): Record<string, CellValue> {
  return Object.fromEntries(
    Object.entries(input).map(([id, typed]) => {
      const column = columns.find((c) => c.id === id);
      if (!column)
        throw new AppError('invalid_request', 'Kolom ini tidak ada lagi. Muat ulang halaman.');
      if (typed === null || (typeof typed === 'string' && typed.trim() === '')) return [id, null];
      // People type `12,5` in a percent column and mean 12,5%, never 1.250%.
      const text =
        column.type === 'percent' && typeof typed === 'string' && !typed.trim().endsWith('%')
          ? `${typed.trim()}%`
          : typed;
      const value = convertValue(text, column.type, SHOWN_FORMAT);
      if (value === null)
        throw new AppError(
          'invalid_request',
          `Isi ${column.display_name} dengan ${EXAMPLES[column.type]}.`,
        );
      return [id, value];
    }),
  );
}
