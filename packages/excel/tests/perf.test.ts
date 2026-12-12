// Measures read time and memory. Runs only when PERF_ROWS is set, so normal tests stay fast:
//   PERF_ROWS=50000 PERF_KIND=xlsx PERF_OUT=/tmp/result.txt pnpm exec vitest run packages/excel/tests/perf
// Run one size per process so that the peak memory numbers do not mix.
import { appendFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { readBytes } from '../src';

const rows = Number(process.env.PERF_ROWS ?? 0);
const kind = process.env.PERF_KIND ?? 'xlsx';

it.skipIf(!rows)(`read ${rows} rows x 10 columns (${kind})`, { timeout: 300_000 }, () => {
  let data: Uint8Array;
  if (kind === 'csv') {
    const lines: string[] = ['Tanggal;Kode;Nama;Qty;Harga;Total;Kota;Status;Catatan;Telepon'];
    for (let i = 1; i < rows; i++) {
      lines.push(
        `${String(1 + (i % 28)).padStart(2, '0')}/11/2026;P${String(i).padStart(5, '0')};Produk ${i % 500};${i % 9};${(i % 90) * 1000 + 1500};${(i * 13) % 1000000};Kota ${i % 40};Aktif;Catatan nomor ${i};08120000${String(i).padStart(4, '0')}`,
      );
    }
    data = new TextEncoder().encode(lines.join('\r\n'));
  } else {
    const ws: XLSX.WorkSheet = {};
    const header = [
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
    header.forEach((h, c) => {
      ws[XLSX.utils.encode_cell({ r: 0, c })] = { t: 's', v: h };
    });
    for (let i = 1; i < rows; i++) {
      const values: XLSX.CellObject[] = [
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
      values.forEach((cell, c) => {
        ws[XLSX.utils.encode_cell({ r: i, c })] = cell;
      });
    }
    ws['!ref'] = `A1:J${rows}`;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    data = XLSX.write(wb, {
      type: 'buffer',
      bookType: kind as XLSX.BookType,
      compression: true,
    }) as Uint8Array;
  }
  const mbFile = data.length / 1048576;
  globalThis.gc?.();
  const before = process.memoryUsage();
  const t0 = performance.now();
  const result = readBytes(data);
  const ms = performance.now() - t0;
  const after = process.memoryUsage();
  expect(result[0]?.cells.length).toBe(rows);
  const line = `${kind} ${rows} rows x 10 columns: file ${mbFile.toFixed(1)} MB, read ${Math.round(ms)} ms, heap +${Math.round((after.heapUsed - before.heapUsed) / 1048576)} MB, peak rss ${Math.round(process.resourceUsage().maxRSS / 1024)} MB (rss before read ${Math.round(before.rss / 1048576)} MB)\n`;
  appendFileSync(process.env.PERF_OUT ?? '/dev/null', line);
});
