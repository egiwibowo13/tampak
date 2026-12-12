const HARI_MS = 86_400_000;
const DETIK_HARI = 86_400;
const MENIT_HARI = 1_440;

// Semua hitungan memakai Date.UTC dan getter UTC, tidak pernah zona waktu lokal.
const AWAL_1900_SETELAH_60 = Date.UTC(1899, 11, 30);
const AWAL_1900_SEBELUM_60 = Date.UTC(1899, 11, 31);
const AWAL_1904 = Date.UTC(1904, 0, 1);

const dua = (n: number) => (n < 10 ? `0${n}` : String(n));

/**
 * Nomor seri Excel menjadi `YYYY-MM-DD`. Bagian jam dibuang.
 *
 * Sistem 1900 menganggap 1900 tahun kabisat, jadi nomor 60 (29 Februari 1900) tidak ada di
 * kalender dan nomor di atasnya bergeser satu hari. Nomor 60, negatif, nol di sistem 1900, atau di
 * luar tahun 9999 menghasilkan `null`, dan pemanggil harus membiarkan angkanya apa adanya.
 */
export function serialKeTanggal(serial: number, date1904 = false): string | null {
  if (!Number.isFinite(serial)) return null;
  // Bulatkan ke detik terdekat dulu supaya 45000.99999999 tidak turun ke hari sebelumnya.
  const n = Math.floor(Math.round(serial * DETIK_HARI) / DETIK_HARI);
  let ms: number;
  if (date1904) {
    if (n < 0) return null;
    ms = AWAL_1904 + n * HARI_MS;
  } else {
    if (n < 1 || n === 60) return null;
    ms = (n < 60 ? AWAL_1900_SEBELUM_60 : AWAL_1900_SETELAH_60) + n * HARI_MS;
  }
  const d = new Date(ms);
  const tahun = d.getUTCFullYear();
  if (tahun > 9999) return null;
  return `${String(tahun).padStart(4, '0')}-${dua(d.getUTCMonth() + 1)}-${dua(d.getUTCDate())}`;
}

/**
 * Pecahan hari (atau nomor seri) menjadi `HH:MM`, dibulatkan ke menit terdekat. Biasanya jam
 * dibatasi 00 sampai 23. Dengan `berlalu` (format `[h]:mm`, lama kerja) jam boleh lebih dari 23.
 */
export function serialKeJam(serial: number, berlalu = false): string | null {
  if (!Number.isFinite(serial) || serial < 0) return null;
  let total = Math.round(serial * MENIT_HARI);
  if (!berlalu) total %= MENIT_HARI;
  return `${dua(Math.floor(total / 60))}:${dua(total % 60)}`;
}
