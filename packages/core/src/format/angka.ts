/** Teks untuk nilai kosong (null, NaN, tak hingga). */
export const TEKS_KOSONG = 'Belum ada data';

const kosong = (n: number | null | undefined): n is null | undefined =>
  n === null || n === undefined || !Number.isFinite(n);

/**
 * Angka biasa gaya Indonesia: titik ribuan, koma desimal. Tidak memakai Intl atau locale mesin.
 * Bawaannya paling banyak 2 desimal tanpa nol di ekor (`12,5`, `0,3`). Nilai bukan nol yang
 * membulat ke 0 pada bawaan ditampilkan sampai digit penting pertama (0,004). Jika `maksDesimal`
 * diisi, angka dibulatkan persis sebanyak itu. Pembulatan setengah menjauhi nol, dan hasil yang
 * membulat ke nol tidak diberi tanda minus.
 */
export function formatAngka(
  n: number | null | undefined,
  opsi: { maksDesimal?: number; minDesimal?: number } = {},
): string {
  if (kosong(n)) return TEKS_KOSONG;
  let maks = opsi.maksDesimal ?? 2;
  if (opsi.maksDesimal === undefined && n !== 0 && Math.abs(n) < 0.005) {
    maks = Math.min(10, -Math.floor(Math.log10(Math.abs(n))));
  }
  const { teks, negatif } = susun(n, maks, opsi.minDesimal ?? 0);
  return negatif ? `-${teks}` : teks;
}

/** Pecahan menjadi persen: 0.945 menjadi `94,5%`. */
export function formatPersen(pecahan: number | null | undefined, maksDesimal = 1): string {
  if (kosong(pecahan)) return TEKS_KOSONG;
  const { teks, negatif } = susun(pecahan * 100, maksDesimal, 0);
  return `${negatif ? '-' : ''}${teks}%`;
}

/** `Rp 1.500.000`, negatif `-Rp 1.500.000`. Rupiah dibulatkan ke satuan. */
export function formatRupiah(n: number | null | undefined): string {
  if (kosong(n)) return TEKS_KOSONG;
  const { teks, negatif } = susun(n, 0, 0);
  return `${negatif ? '-' : ''}Rp ${teks}`;
}

const SATUAN = [
  { bagi: 1, akhiran: '' },
  { bagi: 1e3, akhiran: ' rb' },
  { bagi: 1e6, akhiran: ' jt' },
  { bagi: 1e9, akhiran: ' M' },
  { bagi: 1e12, akhiran: ' T' },
] as const;

/**
 * Rupiah ringkas dengan tiga angka penting: `Rp 84,2 jt`, `Rp 2,48 M`, `Rp 950`. Jika pembulatan
 * mencapai 1.000 satuan, naik ke satuan berikutnya (999.950 rb menjadi `Rp 1 jt`).
 */
export function formatRupiahRingkas(n: number | null | undefined): string {
  if (kosong(n)) return TEKS_KOSONG;
  const abs = Math.abs(n);
  let i = 0;
  while (i < SATUAN.length - 1 && abs >= (SATUAN[i + 1]?.bagi ?? Number.POSITIVE_INFINITY)) i++;

  for (;;) {
    const satuan = SATUAN[i] as (typeof SATUAN)[number];
    const nilai = abs / satuan.bagi;
    const desimal = i === 0 || nilai >= 100 ? 0 : nilai >= 10 ? 1 : 2;
    const { teks, negatif, nol } = susun(n < 0 ? -nilai : nilai, desimal, 0);
    const bulat = Number(teks.replaceAll('.', '').replace(',', '.'));
    if (bulat >= 1000 && i < SATUAN.length - 1) {
      i++;
      continue;
    }
    return `${negatif && !nol ? '-' : ''}Rp ${teks}${satuan.akhiran}`;
  }
}

/** Ukuran file: `10 MB`, `1,5 MB`, `512 KB`. Satuan 1024, sama dengan `BATAS.ukuranFile`. */
export function formatUkuranFile(byte: number | null | undefined): string {
  if (kosong(byte)) return TEKS_KOSONG;
  const abs = Math.abs(byte);
  if (abs < 1024) return `${formatAngka(abs, { maksDesimal: 0 })} B`;
  if (abs < 1024 * 1024) return `${formatAngka(abs / 1024, { maksDesimal: 1 })} KB`;
  if (abs < 1024 ** 3) return `${formatAngka(abs / 1024 ** 2, { maksDesimal: 1 })} MB`;
  return `${formatAngka(abs / 1024 ** 3, { maksDesimal: 1 })} GB`;
}

function susun(n: number, maks: number, min: number) {
  const abs = Math.abs(n);
  const p = 10 ** maks;
  // Selisih kecil menjaga 1.005 dan sejenisnya tidak turun akibat representasi biner.
  const bulat = Math.round(abs * p * (1 + Number.EPSILON)) / p;
  const [depan = '0', belakang = ''] = bulat.toFixed(maks).split('.');
  let pecahan = belakang;
  while (pecahan.length > min && pecahan.endsWith('0')) pecahan = pecahan.slice(0, -1);
  const ribuan = depan.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const nol = bulat === 0;
  return {
    teks: pecahan ? `${ribuan},${pecahan}` : ribuan,
    negatif: n < 0 && !nol,
    nol,
  };
}
