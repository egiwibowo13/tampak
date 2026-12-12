import { BATAS, type GayaSel, type NilaiSel, type SheetMentah, uraiCsv } from '@tampak/core';
import { galat } from './galat';

/** Semua sel CSV tetap teks mentah. Menafsirkan angka dan tanggal adalah tugas deteksi. */
export function csvKeSheet(teks: string, nama: string): SheetMentah {
  const { baris } = uraiCsv(teks);
  const sel: NilaiSel[][] = [];
  const gaya: (GayaSel | null)[][] = [];
  let terakhir = 0;

  for (let r = 0; r < baris.length; r++) {
    const sumber = baris[r] as string[];
    const nilai: NilaiSel[] = [];
    const g: (GayaSel | null)[] = [];
    let akhir = -1;
    for (let c = 0; c < sumber.length; c++) {
      const v = sumber[c] as string;
      const isi = v.trim() === '' ? null : v;
      nilai.push(isi);
      g.push(isi === null ? null : 'umum');
      if (isi !== null) akhir = c;
    }
    nilai.length = akhir + 1;
    g.length = akhir + 1;
    if (akhir >= 0) terakhir = r + 1;
    sel.push(nilai);
    gaya.push(g);
  }
  sel.length = terakhir;
  gaya.length = terakhir;
  if (terakhir > BATAS.jumlahBaris) throw galat.terlaluBanyakBaris(nama);
  return { nama, indeks: 0, tersembunyi: false, sel, gaya, gabungan: [] };
}
