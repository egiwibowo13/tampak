import { describe, expect, it } from 'vitest';
import { guessDelimiter, parseCsv } from './csv';

describe('parseCsv', () => {
  it('semicolon with decimal comma', () => {
    const r = parseCsv('Nama;Harga;Tanggal\nBudi;12,5;05/11/2026\nSari;1.500.000;06/11/2026\n');
    expect(r.delimiter).toBe(';');
    expect(r.rows).toEqual([
      ['Nama', 'Harga', 'Tanggal'],
      ['Budi', '12,5', '05/11/2026'],
      ['Sari', '1.500.000', '06/11/2026'],
    ]);
  });

  it('comma and tab', () => {
    expect(parseCsv('a,b,c\n1,2,3\n4,5,6').delimiter).toBe(',');
    expect(parseCsv('a\tb\tc\n1,5\t2\t3\n4,5\t5\t6').delimiter).toBe('\t');
  });

  it('commas inside numbers do not beat semicolons', () => {
    expect(guessDelimiter('Item;Harga\nA;1,5\nB;2,5\nC;10\n')).toBe(';');
  });

  it('a one column report title above the table does not confuse the guess', () => {
    const r = parseCsv('LAPORAN TOKO\n\nNama;Qty;Harga\nA;1;2,5\nB;2;3,5\n');
    expect(r.delimiter).toBe(';');
    expect(r.rows[0]).toEqual(['LAPORAN TOKO']);
    expect(r.rows[1]).toEqual(['']);
  });

  it('quotes, doubled quotes, and line breaks inside a cell', () => {
    const r = parseCsv('a;b\n"x;y";"dia berkata ""halo""\nlagi"\n');
    expect(r.rows[1]).toEqual(['x;y', 'dia berkata "halo"\nlagi']);
  });

  it('CRLF, CR, BOM, and a last row without a line break', () => {
    expect(parseCsv('﻿a;b\r\n1;2\r\n3;4').rows).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ]);
    expect(parseCsv('a;b\r1;2').rows).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('empty cells at the end of a row', () => {
    expect(parseCsv('a;b;c\n1;;\n;;').rows).toEqual([
      ['a', 'b', 'c'],
      ['1', '', ''],
      ['', '', ''],
    ]);
  });

  it('sep= hint from Excel', () => {
    const r = parseCsv('sep=;\na;b\n1;2');
    expect(r.delimiter).toBe(';');
    expect(r.rows[0]).toEqual(['a', 'b']);
  });

  it('values stay raw text', () => {
    const r = parseCsv('tel;tgl\n0812345678;05/11/2026\nP0012;1.500');
    expect(r.rows[1]).toEqual(['0812345678', '05/11/2026']);
    expect(r.rows[2]).toEqual(['P0012', '1.500']);
  });
});
