const MB = 1024 * 1024;

/** Batas MVP (K6, K7, K9). Server tetap memeriksa sendiri, angka ini untuk pesan di browser. */
export const BATAS = {
  ukuranFile: 10 * MB,
  jumlahBaris: 100_000,
  kuotaMb: 15,
  panggilanAiPerJam: 60,
  barisContohAi: 20,
} as const;
