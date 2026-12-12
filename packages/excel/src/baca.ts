import { BATAS, type BerkasMasuk, GalatTampak, type SheetMentah } from '@tampak/core';
import * as XLSX from 'xlsx';
import { csvKeSheet } from './csv';
import { galat } from './galat';
import { tentukanJenis } from './jenis';
import { ubahSheet } from './sheet';

const NAMA_CSV = 'Sheet1';

/** `sheetRows` membatasi pembacaan supaya file jutaan baris tidak menghabiskan memori. */
const OPSI: XLSX.ParsingOptions = {
  dense: true,
  cellNF: true,
  cellDates: false,
  cellText: false,
  cellFormula: false,
  cellStyles: false,
  sheetStubs: false,
  sheetRows: BATAS.jumlahBaris + 1,
};

/**
 * Membaca .xlsx, .xls, .csv (dan HTML bernama .xls dari aplikasi kasir) menjadi `SheetMentah`.
 * Jenis ditentukan dari isi file. Bisa dijalankan di Web Worker maupun Node.
 */
export async function readWorkbook(file: BerkasMasuk): Promise<SheetMentah[]> {
  if (file.size > BATAS.ukuranFile) throw galat.terlaluBesar();
  let buf: ArrayBuffer;
  try {
    buf = await file.arrayBuffer();
  } catch {
    throw galat.rusak();
  }
  if (buf.byteLength > BATAS.ukuranFile) throw galat.terlaluBesar();
  return bacaByte(new Uint8Array(buf));
}

/** Inti pembacaan, dipisah dari `File` supaya mudah dites. */
export function bacaByte(data: Uint8Array): SheetMentah[] {
  const { jenis, teks } = tentukanJenis(data);

  if (jenis === 'csv') return [csvKeSheet(teks ?? '', NAMA_CSV)];

  let buku: XLSX.WorkBook;
  try {
    if (jenis === 'html') {
      // `raw` menjaga isi sel tetap teks: "0812..." tidak menjadi angka dan tanggal tidak berubah.
      buku = XLSX.read(teks, { ...OPSI, type: 'string', raw: true });
    } else if (jenis === 'xml_excel') {
      buku = XLSX.read(teks, { ...OPSI, type: 'string' });
    } else {
      buku = XLSX.read(data, { ...OPSI, type: 'array' });
    }
  } catch (e) {
    if (e instanceof GalatTampak) throw e;
    const pesan = e instanceof Error ? e.message : '';
    if (/password|encrypt/i.test(pesan)) throw galat.terkunci();
    throw galat.rusak();
  }

  if (buku.SheetNames.length === 0) throw galat.formatTidakDidukung();

  const date1904 = adalah1904(buku.Workbook?.WBProps?.date1904);
  return buku.SheetNames.map((nama, i) => {
    const ws = buku.Sheets[nama];
    const sembunyi = Number(buku.Workbook?.Sheets?.[i]?.Hidden ?? 0) > 0;
    if (!ws) return { nama, indeks: i, tersembunyi: sembunyi, sel: [], gaya: [], gabungan: [] };
    return ubahSheet(ws, nama, i, sembunyi, date1904);
  });
}

function adalah1904(v: unknown): boolean {
  return v === true || v === 1 || v === '1' || v === 'true';
}
