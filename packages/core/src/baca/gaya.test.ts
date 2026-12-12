import { describe, expect, it } from 'vitest';
import { bacaFormat, gayaDariFormat } from './gaya';

const kasus: [string | undefined, string][] = [
  [undefined, 'umum'],
  ['General', 'umum'],
  ['@', 'umum'],
  ['0', 'umum'],
  ['#,##0', 'umum'],
  ['#,##0.00', 'umum'],
  ['0.00E+00', 'umum'],
  ['0 "pcs"', 'umum'],
  ['#,##0 \\p\\c\\s', 'umum'],
  ['m/d/yy', 'tanggal'],
  ['dd/mm/yyyy', 'tanggal'],
  ['d-mmm-yy', 'tanggal'],
  ['mmmm yyyy', 'tanggal'],
  ['mmm', 'tanggal'],
  ['[$-421]dddd, d mmmm yyyy', 'tanggal'],
  ['dd/mm/yyyy hh:mm', 'tanggal'],
  ['yyyy-mm-dd h:mm:ss', 'tanggal'],
  ['h:mm', 'jam'],
  ['hh:mm:ss', 'jam'],
  ['h:mm AM/PM', 'jam'],
  ['[h]:mm', 'jam'],
  ['mm:ss', 'jam'],
  ['0%', 'persen'],
  ['0.0%', 'persen'],
  ['0.00%;[Red]-0.00%', 'persen'],
  ['"Rp" #,##0', 'mata_uang'],
  ['_("Rp"* #,##0_);_("Rp"* \\(#,##0\\);_("Rp"* "-"_);_(@_)', 'mata_uang'],
  ['[$Rp-421] #,##0', 'mata_uang'],
  ['[$Rp-421]#,##0.00', 'mata_uang'],
  ['"$"#,##0.00', 'mata_uang'],
  ['$#,##0', 'mata_uang'],
  ['_($* #,##0.00_)', 'mata_uang'],
  ['[$€-2] #,##0.00', 'mata_uang'],
  ['#,##0;[Red]"Rp" -#,##0', 'umum'],
  ['[$-409]0.00', 'umum'],
];

describe('gayaDariFormat', () => {
  it.each(kasus)('%s menjadi %s', (format, gaya) => {
    expect(gayaDariFormat(format)).toBe(gaya);
  });

  it('jam berlalu hanya untuk [h]', () => {
    expect(bacaFormat('[h]:mm').berlalu).toBe(true);
    expect(bacaFormat('h:mm').berlalu).toBe(false);
  });
});
