// Ukuran waktu baca dan memori. Hanya jalan jika KINERJA_BARIS diisi, supaya tes biasa tetap cepat:
//   KINERJA_BARIS=50000 KINERJA_JENIS=xlsx KINERJA_KELUAR=/tmp/hasil.txt pnpm exec vitest run packages/excel/tests/kinerja
// Jalankan satu ukuran per proses supaya angka memori puncak tidak bercampur.
import { appendFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { bacaByte } from '../src';

const baris = Number(process.env.KINERJA_BARIS ?? 0);
const jenis = process.env.KINERJA_JENIS ?? 'xlsx';

it.skipIf(!baris)(`baca ${baris} baris x 10 kolom (${jenis})`, { timeout: 300_000 }, () => {
  let data: Uint8Array;
  if (jenis === 'csv') {
    const b: string[] = ['Tanggal;Kode;Nama;Qty;Harga;Total;Kota;Status;Catatan;Telepon'];
    for (let i = 1; i < baris; i++) {
      b.push(
        `${String(1 + (i % 28)).padStart(2, '0')}/11/2026;P${String(i).padStart(5, '0')};Produk ${i % 500};${i % 9};${(i % 90) * 1000 + 1500};${(i * 13) % 1000000};Kota ${i % 40};Aktif;Catatan nomor ${i};08120000${String(i).padStart(4, '0')}`,
      );
    }
    data = new TextEncoder().encode(b.join('\r\n'));
  } else {
    const ws: XLSX.WorkSheet = {};
    const hdr = [
      'Tanggal',
      'Kode',
      'Nama',
      'Qty',
      'Harga',
      'Total',
      'Kota',
      'Status',
      'Catatan',
      'Telepon',
    ];
    hdr.forEach((h, c) => {
      ws[XLSX.utils.encode_cell({ r: 0, c })] = { t: 's', v: h };
    });
    for (let i = 1; i < baris; i++) {
      const v: XLSX.CellObject[] = [
        { t: 'n', v: 46000 + (i % 90), z: 'dd/mm/yyyy' },
        { t: 's', v: `P${String(i).padStart(5, '0')}` },
        { t: 's', v: `Produk ${i % 500}` },
        { t: 'n', v: i % 9 },
        { t: 'n', v: (i % 90) * 1000 + 1500, z: '"Rp" #,##0' },
        { t: 'n', v: (i * 13) % 1000000, z: '"Rp" #,##0' },
        { t: 's', v: `Kota ${i % 40}` },
        { t: 's', v: 'Aktif' },
        { t: 's', v: `Catatan nomor ${i}` },
        { t: 's', v: `08120000${String(i).padStart(4, '0')}` },
      ];
      v.forEach((cell, c) => {
        ws[XLSX.utils.encode_cell({ r: i, c })] = cell;
      });
    }
    ws['!ref'] = `A1:J${baris}`;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    data = XLSX.write(wb, {
      type: 'buffer',
      bookType: jenis as XLSX.BookType,
      compression: true,
    }) as Uint8Array;
  }
  const mbFile = data.length / 1048576;
  globalThis.gc?.();
  const sebelum = process.memoryUsage();
  const t0 = performance.now();
  const hasil = bacaByte(data);
  const ms = performance.now() - t0;
  const sesudah = process.memoryUsage();
  expect(hasil[0]?.sel.length).toBe(baris);
  const baris1 = `${jenis} ${baris} baris x 10 kolom: file ${mbFile.toFixed(1)} MB, baca ${Math.round(ms)} ms, heap +${Math.round((sesudah.heapUsed - sebelum.heapUsed) / 1048576)} MB, rss puncak ${Math.round(process.resourceUsage().maxRSS / 1024)} MB (sebelum baca ${Math.round(sebelum.rss / 1048576)} MB)\n`;
  appendFileSync(process.env.KINERJA_KELUAR ?? '/dev/null', baris1);
});
