import { galat } from './galat';

/**
 * Jenis ditentukan dari isi file, bukan ekstensi. Orang sering mengganti nama file, dan aplikasi
 * kasir menamai halaman HTML sebagai .xls.
 */
export type Jenis = 'xlsx' | 'xls' | 'html' | 'xml_excel' | 'csv';

export type HasilJenis = { jenis: Jenis; teks?: string };

const latin1 = new TextDecoder('latin1');

const ada = (data: Uint8Array, ...byte: number[]) => byte.every((b, i) => data[i] === b);

function cari(data: Uint8Array, kata: string, utf16 = false): boolean {
  const pola = utf16
    ? [...kata].flatMap((c) => [c.charCodeAt(0), 0])
    : [...kata].map((c) => c.charCodeAt(0));
  const awal = pola[0] as number;
  const akhir = data.length - pola.length;
  for (let i = data.indexOf(awal); i !== -1 && i <= akhir; i = data.indexOf(awal, i + 1)) {
    let cocok = true;
    for (let j = 1; j < pola.length; j++) {
      if (data[i + j] !== pola[j]) {
        cocok = false;
        break;
      }
    }
    if (cocok) return true;
  }
  return false;
}

/** UTF 8 (dengan atau tanpa BOM) lebih dulu, lalu Windows 1252 jika ada byte yang tidak sah. */
export function dekodeTeks(data: Uint8Array): string {
  if (ada(data, 0xff, 0xfe)) return new TextDecoder('utf-16le').decode(data.subarray(2));
  if (ada(data, 0xfe, 0xff)) return new TextDecoder('utf-16be').decode(data.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(data);
  } catch {
    return new TextDecoder('windows-1252').decode(data);
  }
}

export function tentukanJenis(data: Uint8Array): HasilJenis {
  if (data.length === 0) throw galat.kosong();

  // ZIP: xlsx, atau dokumen lain yang juga ZIP (docx, pptx, zip biasa).
  if (ada(data, 0x50, 0x4b, 0x03, 0x04) || ada(data, 0x50, 0x4b, 0x05, 0x06)) {
    const daftar = latin1.decode(data.subarray(0, 65_536)) + latin1.decode(data.subarray(-524_288));
    if (daftar.includes('xl/workbook') || daftar.includes('xl/_rels/workbook')) {
      return { jenis: 'xlsx' };
    }
    throw galat.formatTidakDidukung();
  }

  // OLE2: .xls lama, atau xlsx berkata sandi (dibungkus OLE2), atau .doc dan sejenisnya.
  if (ada(data, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) {
    if (cari(data, 'EncryptedPackage', true)) throw galat.terkunci();
    if (cari(data, 'Workbook', true) || cari(data, 'Book', true)) return { jenis: 'xls' };
    throw galat.formatTidakDidukung();
  }

  // Format biner lain yang sering salah diupload.
  if (
    ada(data, 0x25, 0x50, 0x44, 0x46) || // PDF
    ada(data, 0x89, 0x50, 0x4e, 0x47) || // PNG
    ada(data, 0xff, 0xd8, 0xff) || // JPEG
    ada(data, 0x47, 0x49, 0x46, 0x38) || // GIF
    ada(data, 0x1f, 0x8b) || // gzip
    ada(data, 0x52, 0x61, 0x72, 0x21) || // RAR
    ada(data, 0x37, 0x7a, 0xbc, 0xaf) // 7z
  ) {
    throw galat.formatTidakDidukung();
  }

  const utf16 = ada(data, 0xff, 0xfe) || ada(data, 0xfe, 0xff);
  if (!utf16 && data.subarray(0, 4096).includes(0)) throw galat.formatTidakDidukung();

  const teks = dekodeTeks(data);
  const awal = teks.replace(/^﻿/, '').trimStart();
  const kepala = awal.slice(0, 2000);

  if (awal.startsWith('<')) {
    if (/urn:schemas-microsoft-com:office:spreadsheet/i.test(kepala)) {
      return { jenis: 'xml_excel', teks };
    }
    if (/<table[\s>]/i.test(awal)) return { jenis: 'html', teks };
    throw galat.formatTidakDidukung();
  }
  if (awal.startsWith('{\\rtf')) throw galat.formatTidakDidukung();
  if (awal.startsWith('{') || awal.startsWith('[')) {
    try {
      JSON.parse(awal);
      throw galat.formatTidakDidukung();
    } catch (e) {
      if (e instanceof Error && e.name.startsWith('GalatTampak:')) throw e;
    }
  }
  return { jenis: 'csv', teks };
}
