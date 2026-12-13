import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rawSheetSchema } from '@tampak/core';
import { afterAll, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { readWorkbook } from '../src';
import { TIME_ZONES, toFile } from './helpers';

const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'fixtures');
const TZ_BEFORE = process.env.TZ;
afterAll(() => {
  if (TZ_BEFORE === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_BEFORE;
});

type ExpectedSheet = {
  name: string;
  index: number;
  hidden: boolean;
  row_count: number;
  merges: string[];
  head_cells: unknown[][];
  head_styles: unknown[][];
  tail: { start_row: number; cells: unknown[][]; styles: unknown[][] };
  fingerprint: string;
};

type Expected = {
  file: string;
  kind: string;
  reading: { sheets: ExpectedSheet[] };
};

const files = readdirSync(FOLDER).filter((f) => f.endsWith('.expected.json'));

describe('fixture', () => {
  it('has five fixtures or more', () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
  });

  describe.each(files)('%s', (name) => {
    const expected = JSON.parse(readFileSync(join(FOLDER, name), 'utf8')) as Expected;
    const data = readFileSync(join(FOLDER, expected.file));

    it.each(TIME_ZONES)('reading matches expected with TZ %s', async (zone) => {
      process.env.TZ = zone;
      const result = await readWorkbook(toFile(data, expected.file));
      expect(result.map((s) => s.name)).toEqual(expected.reading.sheets.map((s) => s.name));

      result.forEach((s, i) => {
        const h = expected.reading.sheets[i] as ExpectedSheet;
        expect(rawSheetSchema.safeParse(s).success).toBe(true);
        expect(s.index).toBe(h.index);
        expect(s.hidden).toBe(h.hidden);
        expect(s.cells.length).toBe(h.row_count);
        expect(s.styles.length).toBe(h.row_count);
        expect(
          s.merges.map((g) =>
            XLSX.utils.encode_range({
              s: { r: g.row_start, c: g.col_start },
              e: { r: g.row_end, c: g.col_end },
            }),
          ),
        ).toEqual(h.merges);
        expect(s.cells.slice(0, h.head_cells.length)).toEqual(h.head_cells);
        expect(s.styles.slice(0, h.head_styles.length)).toEqual(h.head_styles);
        expect(s.cells.slice(h.tail.start_row - 1)).toEqual(h.tail.cells);
        expect(s.styles.slice(h.tail.start_row - 1)).toEqual(h.tail.styles);
        // The whole sheet, not only the samples.
        const fingerprint = createHash('sha256')
          .update(JSON.stringify({ cells: s.cells, styles: s.styles }))
          .digest('hex');
        expect(fingerprint).toBe(h.fingerprint);
      });
    });
  });
});
