import {
  BATAS,
  bacaFormat,
  type GayaSel,
  type NilaiSel,
  type Rentang,
  type SheetMentah,
  serialKeJam,
  serialKeTanggal,
} from '@tampak/core';
import type { CellObject, WorkSheet } from 'xlsx';
import { SSF } from 'xlsx';
import { galat } from './galat';

type Sel = { nilai: NilaiSel; gaya: GayaSel | null };

function teksFormat(z: CellObject['z']): string | undefined {
  if (typeof z === 'number') return SSF.get_table()[z];
  return z;
}

const KOSONG: Sel = { nilai: null, gaya: null };

function ubahSel(sel: CellObject | undefined, date1904: boolean): Sel {
  if (!sel) return KOSONG;
  switch (sel.t) {
    case 'e':
      return { nilai: null, gaya: 'galat' };
    case 'b':
      return { nilai: Boolean(sel.v), gaya: 'umum' };
    case 's': {
      const v = sel.v;
      if (typeof v !== 'string' || v.trim() === '') return KOSONG;
      return { nilai: v, gaya: 'umum' };
    }
    case 'n': {
      const v = sel.v;
      if (typeof v !== 'number' || !Number.isFinite(v)) return KOSONG;
      const format = bacaFormat(teksFormat(sel.z));
      // Jika tidak bisa diubah (misalnya nomor 60 atau di luar jangkauan), angkanya dibiarkan.
      if (format.gaya === 'tanggal') {
        const t = serialKeTanggal(v, date1904);
        return t === null ? { nilai: v, gaya: 'umum' } : { nilai: t, gaya: 'tanggal' };
      }
      if (format.gaya === 'jam') {
        const j = serialKeJam(v, format.berlalu);
        return j === null ? { nilai: v, gaya: 'umum' } : { nilai: j, gaya: 'jam' };
      }
      return { nilai: v, gaya: format.gaya };
    }
    default:
      // Sel kosong bergaya ('z') atau tipe yang tidak dikenal.
      return KOSONG;
  }
}

/**
 * Sheet SheetJS (mode `dense`) menjadi `SheetMentah`. Area dihitung dari sel yang terisi, bukan
 * `!ref`. Nilai sel gabungan tidak disebar.
 */
export function ubahSheet(
  ws: WorkSheet,
  nama: string,
  indeks: number,
  tersembunyi: boolean,
  date1904: boolean,
): SheetMentah {
  const data = (ws['!data'] ?? []) as (CellObject | undefined)[][];
  // Sheet tersembunyi dilewati, jadi ukurannya tidak boleh menggagalkan seluruh file.
  if (tersembunyi && data.length > BATAS.jumlahBaris) {
    return { nama, indeks, tersembunyi, sel: [], gaya: [], gabungan: [] };
  }
  const sel: NilaiSel[][] = [];
  const gaya: (GayaSel | null)[][] = [];
  let baris = 0;

  for (let r = 0; r < data.length; r++) {
    const sumber = data[r];
    const nilai: NilaiSel[] = [];
    const g: (GayaSel | null)[] = [];
    if (sumber) {
      let akhir = -1;
      for (let c = 0; c < sumber.length; c++) {
        const s = ubahSel(sumber[c], date1904);
        nilai.push(s.nilai);
        g.push(s.gaya);
        if (s.gaya !== null) akhir = c;
      }
      nilai.length = akhir + 1;
      g.length = akhir + 1;
      if (akhir >= 0) baris = r + 1;
    }
    sel.push(nilai);
    gaya.push(g);
  }
  sel.length = baris;
  gaya.length = baris;
  if (baris > BATAS.jumlahBaris && tersembunyi) {
    return { nama, indeks, tersembunyi, sel: [], gaya: [], gabungan: [] };
  }
  if (baris > BATAS.jumlahBaris) throw galat.terlaluBanyakBaris(nama);

  const gabungan: Rentang[] = [];
  for (const m of ws['!merges'] ?? []) {
    if (m.s.r === m.e.r && m.s.c === m.e.c) continue;
    gabungan.push({
      baris_awal: m.s.r,
      kolom_awal: m.s.c,
      baris_akhir: m.e.r,
      kolom_akhir: m.e.c,
    });
  }
  return { nama, indeks, tersembunyi, sel, gaya, gabungan };
}
