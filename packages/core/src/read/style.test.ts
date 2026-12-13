import { describe, expect, it } from 'vitest';
import { readFormat, styleFromFormat } from './style';

const cases: [string | undefined, string][] = [
  [undefined, 'general'],
  ['General', 'general'],
  ['@', 'general'],
  ['0', 'general'],
  ['#,##0', 'general'],
  ['#,##0.00', 'general'],
  ['0.00E+00', 'general'],
  ['0 "pcs"', 'general'],
  ['#,##0 \\p\\c\\s', 'general'],
  ['m/d/yy', 'date'],
  ['dd/mm/yyyy', 'date'],
  ['d-mmm-yy', 'date'],
  ['mmmm yyyy', 'date'],
  ['mmm', 'date'],
  ['[$-421]dddd, d mmmm yyyy', 'date'],
  ['dd/mm/yyyy hh:mm', 'date'],
  ['yyyy-mm-dd h:mm:ss', 'date'],
  ['h:mm', 'time'],
  ['hh:mm:ss', 'time'],
  ['h:mm AM/PM', 'time'],
  ['[h]:mm', 'time'],
  ['mm:ss', 'time'],
  ['0%', 'percent'],
  ['0.0%', 'percent'],
  ['0.00%;[Red]-0.00%', 'percent'],
  ['"Rp" #,##0', 'currency'],
  ['_("Rp"* #,##0_);_("Rp"* \\(#,##0\\);_("Rp"* "-"_);_(@_)', 'currency'],
  ['[$Rp-421] #,##0', 'currency'],
  ['[$Rp-421]#,##0.00', 'currency'],
  ['"$"#,##0.00', 'currency'],
  ['$#,##0', 'currency'],
  ['_($* #,##0.00_)', 'currency'],
  ['[$€-2] #,##0.00', 'currency'],
  ['#,##0;[Red]"Rp" -#,##0', 'general'],
  ['[$-409]0.00', 'general'],
];

describe('styleFromFormat', () => {
  it.each(cases)('%s becomes %s', (format, style) => {
    expect(styleFromFormat(format)).toBe(style);
  });

  it('elapsed time only for [h]', () => {
    expect(readFormat('[h]:mm').elapsed).toBe(true);
    expect(readFormat('h:mm').elapsed).toBe(false);
  });
});
