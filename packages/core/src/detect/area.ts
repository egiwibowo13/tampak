/** Cell addresses and finding the block of columns that is the table. */
import type { RawSheet } from '../contracts/detection';
import { isBlank } from './cells';

export type Area = { firstRow: number; lastRow: number; firstColumn: number; lastColumn: number };

/** 0 is `A`, 26 is `AA`. */
export function columnLetter(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

const columnIndex = (letters: string) =>
  [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export const formatArea = (a: Area) =>
  `${columnLetter(a.firstColumn)}${a.firstRow + 1}:${columnLetter(a.lastColumn)}${a.lastRow + 1}`;

export function parseArea(text: string): Area | null {
  const match = /^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(text.trim().toUpperCase());
  if (!match) return null;
  const [, c1 = '', r1 = '', c2 = '', r2 = ''] = match;
  const area = {
    firstRow: Number(r1) - 1,
    lastRow: Number(r2) - 1,
    firstColumn: columnIndex(c1),
    lastColumn: columnIndex(c2),
  };
  return area.firstRow <= area.lastRow && area.firstColumn <= area.lastColumn ? area : null;
}

/**
 * The filled area of the sheet. Two tables side by side are separated by an empty column, and the
 * one with the most cells wins. `null` for an empty sheet.
 */
export function findArea(sheet: RawSheet): { area: Area; otherTable: boolean } | null {
  const perColumn: number[] = [];
  let firstRow = -1;
  let lastRow = -1;
  for (const [r, row] of sheet.cells.entries()) {
    for (const [c, value] of row.entries()) {
      if (isBlank(value)) continue;
      perColumn[c] = (perColumn[c] ?? 0) + 1;
      if (firstRow < 0) firstRow = r;
      lastRow = r;
    }
  }
  if (firstRow < 0) return null;

  const blocks: { first: number; last: number; cells: number }[] = [];
  for (let c = 0; c < perColumn.length; c++) {
    const count = perColumn[c] ?? 0;
    if (count === 0) continue;
    const block = blocks.at(-1);
    if (block && block.last === c - 1) {
      block.last = c;
      block.cells += count;
    } else blocks.push({ first: c, last: c, cells: count });
  }
  // A block needs two columns and three cells to count as a table of its own.
  const tables = blocks.filter((b) => b.last > b.first && b.cells >= 6);
  const main = [...tables].sort((a, b) => b.cells - a.cells)[0];
  const separate = tables.length > 1 && main;
  return {
    area: {
      firstRow,
      lastRow,
      firstColumn: separate ? main.first : (blocks[0]?.first ?? 0),
      lastColumn: separate ? main.last : (blocks.at(-1)?.last ?? 0),
    },
    otherTable: Boolean(separate),
  };
}
