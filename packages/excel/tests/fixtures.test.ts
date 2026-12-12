import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { skemaSheetMentah } from '@tampak/core';
import { afterAll, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { readWorkbook } from '../src';
import { berkas, ZONA_WAKTU } from './pembantu';

const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'fixtures');
const TZ_AWAL = process.env.TZ;
afterAll(() => {
  if (TZ_AWAL === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_AWAL;
});

type Harapan = {
  berkas: string;
  jenis: string;
  bacaan: {
    sheet: {
      nama: string;
      indeks: number;
      tersembunyi: boolean;
      jumlah_baris: number;
      gabungan: string[];
      sel_awal: unknown[][];
      gaya_awal: unknown[][];
      sel_akhir: { mulai_baris: number; sel: unknown[][]; gaya: unknown[][] };
      sidik: string;
    }[];
  };
};

const daftar = readdirSync(FOLDER).filter((f) => f.endsWith('.harapan.json'));

describe('fixture', () => {
  it('ada lima fixture atau lebih', () => {
    expect(daftar.length).toBeGreaterThanOrEqual(5);
  });

  describe.each(daftar)('%s', (nama) => {
    const harapan = JSON.parse(readFileSync(join(FOLDER, nama), 'utf8')) as Harapan;
    const data = readFileSync(join(FOLDER, harapan.berkas));

    it.each(ZONA_WAKTU)('hasil bacaan sesuai harapan dengan TZ %s', async (zona) => {
      process.env.TZ = zona;
      const hasil = await readWorkbook(berkas(data, harapan.berkas));
      expect(hasil.map((s) => s.nama)).toEqual(harapan.bacaan.sheet.map((s) => s.nama));

      hasil.forEach((s, i) => {
        const h = harapan.bacaan.sheet[i] as Harapan['bacaan']['sheet'][number];
        expect(skemaSheetMentah.safeParse(s).success).toBe(true);
        expect(s.indeks).toBe(h.indeks);
        expect(s.tersembunyi).toBe(h.tersembunyi);
        expect(s.sel.length).toBe(h.jumlah_baris);
        expect(s.gaya.length).toBe(h.jumlah_baris);
        expect(
          s.gabungan.map((g) =>
            XLSX.utils.encode_range({
              s: { r: g.baris_awal, c: g.kolom_awal },
              e: { r: g.baris_akhir, c: g.kolom_akhir },
            }),
          ),
        ).toEqual(h.gabungan);
        expect(s.sel.slice(0, h.sel_awal.length)).toEqual(h.sel_awal);
        expect(s.gaya.slice(0, h.gaya_awal.length)).toEqual(h.gaya_awal);
        expect(s.sel.slice(h.sel_akhir.mulai_baris - 1)).toEqual(h.sel_akhir.sel);
        expect(s.gaya.slice(h.sel_akhir.mulai_baris - 1)).toEqual(h.sel_akhir.gaya);
        // Seluruh isi sheet, bukan hanya contoh.
        const sidik = createHash('sha256')
          .update(JSON.stringify({ sel: s.sel, gaya: s.gaya }))
          .digest('hex');
        expect(sidik).toBe(h.sidik);
      });
    });
  });
});
