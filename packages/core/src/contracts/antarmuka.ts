import type { HasilDeteksi, Kolom, PaksaDeteksi, SheetMentah } from './deteksi.ts';
import type { BarisTabel, HasilWidget } from './hasil.ts';
import type { HasilCocok, Pemetaan, Sinonim, Template } from './template.ts';
import type { Filter, WidgetSpec } from './widget.ts';

/** `packages/core`. Fungsi murni, tanpa I/O. */
export type DeteksiSheet = (s: SheetMentah, paksa?: PaksaDeteksi) => HasilDeteksi;
export type CocokkanTemplate = (kolom: Kolom[], t: Template[], sinonim: Sinonim) => HasilCocok[];
export type IkatTemplate = (t: Template, pemetaan: Pemetaan, sheetId: string) => HalamanTerikat[];
export type DashboardOtomatis = (kolom: Kolom[], sheetId: string) => WidgetSpec[];
export type HalamanTerikat = { judul: string; widget: WidgetSpec[] };

/** Bagian dari `File` milik browser yang dipakai, supaya `core` tidak butuh tipe DOM. */
export type BerkasMasuk = {
  readonly name: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
};

/** `packages/excel`, dijalankan di Web Worker. */
export interface PembacaExcel {
  /** Sheet tersembunyi ikut dikembalikan dengan `tersembunyi: true`. */
  readWorkbook(file: BerkasMasuk): Promise<SheetMentah[]>;
}

export type HalamanTabel = { baris: BarisTabel[]; total_baris: number };
export type PermintaanTabel = {
  mulai: number;
  jumlah: number;
  filter?: Filter[];
  urut?: { kolom: string; arah: 'naik' | 'turun' };
};

/** `packages/data`, dijalankan di Web Worker. */
export interface MesinData {
  toParquet(hasil: HasilDeteksi, kolom: Kolom[]): Promise<Uint8Array>;
  loadSheet(sheetId: string, versi: number): Promise<void>;
  queryWidget(spec: WidgetSpec, filterGlobal: Filter[]): Promise<HasilWidget>;
  queryTabel(sheetId: string, permintaan: PermintaanTabel): Promise<HalamanTabel>;
}
