import { bacaGalat, type Galat } from '@tampak/core';
import { expose } from 'comlink';
import { muatMesin } from '../../src';

const pelanggaran: string[] = [];
self.addEventListener('securitypolicyviolation', (e) => {
  pelanggaran.push(`${e.effectiveDirective} ${e.blockedURI}`);
});

const baris = (tabel: { toArray(): { toJSON(): object }[] }) =>
  tabel.toArray().map((b) => b.toJSON());

const uji = {
  pelanggaran: () => pelanggaran,

  /** Lama memuat dalam ms, atau galat yang diterima pemanggil. */
  async muat(): Promise<{ ms?: number; galat?: Galat | null; sebab?: string }> {
    const mulai = performance.now();
    try {
      await muatMesin();
      return { ms: Math.round(performance.now() - mulai) };
    } catch (e) {
      return { galat: bacaGalat(e), sebab: String((e as Error).cause ?? e) };
    }
  },

  async samaPersis(): Promise<boolean> {
    const [a, b] = await Promise.all([muatMesin(), muatMesin()]);
    return a === b && a === (await muatMesin());
  },

  async versi() {
    const db = await muatMesin();
    const k = await db.connect();
    const hasil = await k.query(`
      SELECT version() AS mesin, extension_version AS parquet, install_mode AS cara
      FROM duckdb_extensions() WHERE extension_name = 'parquet' AND loaded`);
    await k.close();
    return baris(hasil);
  },

  /** Tabel dari `isi` ditulis ke Parquet, dibaca kembali dari byte-nya, lalu dihitung `sql`. */
  async pulangPergi(isi: string, sql: string, parameter: unknown[] = []) {
    const db = await muatMesin();
    const k = await db.connect();
    try {
      const mulai = performance.now();
      await k.query(`COPY (${isi}) TO 'tulis.parquet' (FORMAT parquet, COMPRESSION zstd)`);
      const byte = await db.copyFileToBuffer('tulis.parquet');
      await db.dropFile('tulis.parquet');
      const msTulis = Math.round(performance.now() - mulai);
      const ukuran = byte.byteLength;
      const tanda = String.fromCharCode(...byte.slice(0, 4), ...byte.slice(-4));
      await db.registerFileBuffer('baca.parquet', byte);
      const mulaiHitung = performance.now();
      const siap = await k.prepare(sql);
      const hasil = baris(await siap.query(...parameter));
      const msHitung = Math.round(performance.now() - mulaiHitung);
      await siap.close();
      return { tanda, ukuran, hasil, msTulis, msHitung };
    } finally {
      await db.dropFile('baca.parquet');
      await k.close();
    }
  },

  /** Sengaja menyuruh worker DuckDB mengunduh dari origin lain. */
  async muatDariLuar(alamat: string): Promise<string> {
    const k = await (await muatMesin()).connect();
    try {
      await k.query(`SET custom_extension_repository = '${alamat}'`);
      await k.query('LOAD json');
      return 'berhasil';
    } catch (e) {
      return String(e);
    } finally {
      await k.close();
    }
  },
};

export type Uji = typeof uji;
expose(uji);
