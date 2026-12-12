import { describe, expect, it } from 'vitest';
import { tebakPemisah, uraiCsv } from './csv';

describe('uraiCsv', () => {
  it('titik koma dengan koma desimal', () => {
    const r = uraiCsv('Nama;Harga;Tanggal\nBudi;12,5;05/11/2026\nSari;1.500.000;06/11/2026\n');
    expect(r.pemisah).toBe(';');
    expect(r.baris).toEqual([
      ['Nama', 'Harga', 'Tanggal'],
      ['Budi', '12,5', '05/11/2026'],
      ['Sari', '1.500.000', '06/11/2026'],
    ]);
  });

  it('koma dan tab', () => {
    expect(uraiCsv('a,b,c\n1,2,3\n4,5,6').pemisah).toBe(',');
    expect(uraiCsv('a\tb\tc\n1,5\t2\t3\n4,5\t5\t6').pemisah).toBe('\t');
  });

  it('koma di dalam angka tidak mengalahkan titik koma', () => {
    expect(tebakPemisah('Item;Harga\nA;1,5\nB;2,5\nC;10\n')).toBe(';');
  });

  it('judul laporan satu kolom di atas tidak mengacaukan tebakan', () => {
    const r = uraiCsv('LAPORAN TOKO\n\nNama;Qty;Harga\nA;1;2,5\nB;2;3,5\n');
    expect(r.pemisah).toBe(';');
    expect(r.baris[0]).toEqual(['LAPORAN TOKO']);
    expect(r.baris[1]).toEqual(['']);
  });

  it('kutip, kutip ganda, dan baris baru di dalam sel', () => {
    const r = uraiCsv('a;b\n"x;y";"dia berkata ""halo""\nlagi"\n');
    expect(r.baris[1]).toEqual(['x;y', 'dia berkata "halo"\nlagi']);
  });

  it('CRLF, CR, BOM, dan baris terakhir tanpa newline', () => {
    expect(uraiCsv('﻿a;b\r\n1;2\r\n3;4').baris).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ]);
    expect(uraiCsv('a;b\r1;2').baris).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('sel kosong di ujung baris', () => {
    expect(uraiCsv('a;b;c\n1;;\n;;').baris).toEqual([
      ['a', 'b', 'c'],
      ['1', '', ''],
      ['', '', ''],
    ]);
  });

  it('petunjuk sep= dari Excel', () => {
    const r = uraiCsv('sep=;\na;b\n1;2');
    expect(r.pemisah).toBe(';');
    expect(r.baris[0]).toEqual(['a', 'b']);
  });

  it('nilai tetap teks mentah', () => {
    const r = uraiCsv('tel;tgl\n0812345678;05/11/2026\nP0012;1.500');
    expect(r.baris[1]).toEqual(['0812345678', '05/11/2026']);
    expect(r.baris[2]).toEqual(['P0012', '1.500']);
  });
});
