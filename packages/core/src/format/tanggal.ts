import type { SatuanWaktu } from '../contracts';
import { TEKS_KOSONG } from './angka';

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const POLA = /^(\d{4})-(\d{2})(?:-(\d{2}))?/;

function pisah(iso: string | null | undefined) {
  const m = iso ? POLA.exec(iso) : null;
  if (!m) return null;
  const bulan = Number(m[2]);
  if (bulan < 1 || bulan > 12) return null;
  return { tahun: m[1] as string, bulan, namaBulan: BULAN[bulan - 1] as string, hari: m[3] };
}

/** `2026-11-22` menjadi `22/11/2026`. Hanya string, tidak lewat `Date` dan zona waktu. */
export function formatTanggal(iso: string | null | undefined): string {
  if (iso === null || iso === undefined) return TEKS_KOSONG;
  const p = pisah(iso);
  if (!p?.hari) return iso;
  return `${p.hari}/${String(p.bulan).padStart(2, '0')}/${p.tahun}`;
}

/**
 * Label sumbu grafik. `iso` adalah awal periode: hari `22/11/2026`, minggu `Mgg 22/11/2026`,
 * bulan `Nov 2026`, tahun `2026`.
 */
export function formatPeriode(iso: string | null | undefined, satuan: SatuanWaktu): string {
  if (iso === null || iso === undefined) return TEKS_KOSONG;
  const p = pisah(iso);
  if (!p) return iso;
  switch (satuan) {
    case 'tahun':
      return p.tahun;
    case 'bulan':
      return `${p.namaBulan} ${p.tahun}`;
    case 'minggu':
      return p.hari ? `Mgg ${formatTanggal(iso)}` : `${p.namaBulan} ${p.tahun}`;
    case 'hari':
      return p.hari ? formatTanggal(iso) : `${p.namaBulan} ${p.tahun}`;
  }
}
