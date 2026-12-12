import type { GayaSel } from '../contracts';

type Format = { gaya: GayaSel; berlalu: boolean };

const SIMBOL_MATA_UANG = /[$€£¥]/;
const NAMA_MATA_UANG = /\b(rp|idr|usd|eur|sgd|myr)\b|^(rp|idr)/i;

const cache = new Map<string, Format>();

/**
 * Format angka Excel (misalnya `dd/mm/yyyy`, `0.0%`, `_("Rp"* #,##0_)`) menjadi gaya sel.
 * Hanya dipakai untuk sel bertipe angka. Format yang tidak dikenal menjadi `umum`.
 */
export function bacaFormat(format: string | undefined | null): Format {
  if (!format || format === 'General' || format === '@') return UMUM;
  const ada = cache.get(format);
  if (ada) return ada;
  const hasil = urai(format);
  if (cache.size < 500) cache.set(format, hasil);
  return hasil;
}

export function gayaDariFormat(format: string | undefined | null): GayaSel {
  return bacaFormat(format).gaya;
}

const UMUM: Format = { gaya: 'umum', berlalu: false };

function urai(format: string): Format {
  const bagian = bagianPertama(format);
  const teksLiteral: string[] = [];
  let simbolDalamKurung = false;
  let berlalu = false;
  let sisa = '';

  for (let i = 0; i < bagian.length; i++) {
    const c = bagian[i] as string;
    if (c === '"') {
      const tutup = bagian.indexOf('"', i + 1);
      const akhir = tutup === -1 ? bagian.length : tutup;
      teksLiteral.push(bagian.slice(i + 1, akhir));
      i = akhir;
    } else if (c === '\\' || c === '_' || c === '*') {
      // Karakter berikutnya literal atau spasi pengisi.
      if (c === '\\') teksLiteral.push(bagian[i + 1] ?? '');
      i++;
    } else if (c === '[') {
      const tutup = bagian.indexOf(']', i + 1);
      const akhir = tutup === -1 ? bagian.length : tutup;
      const isi = bagian.slice(i + 1, akhir);
      if (isi.startsWith('$')) {
        // [$Rp-421] atau [$-409]. Simbol ada sebelum tanda minus, kosong jika hanya lokal.
        const simbol = isi.slice(1).split('-')[0] ?? '';
        if (simbol) {
          simbolDalamKurung = true;
          teksLiteral.push(simbol);
        }
      } else if (/^(h+|m+|s+)$/i.test(isi)) {
        berlalu = true;
        sisa += isi[0];
      }
      i = akhir;
    } else {
      sisa += c;
    }
  }

  const t = sisa.toLowerCase();
  const adaJam = /[hs]/.test(t) || /am\/pm|a\/p/.test(t);
  const adaTanggal = /[dyg]/.test(t) || (t.includes('m') && !adaJam);
  if (adaTanggal) return { gaya: 'tanggal', berlalu: false };
  if (adaJam) return { gaya: 'jam', berlalu };
  if (t.includes('%')) return UMUM_DENGAN('persen');

  const adaMataUang =
    simbolDalamKurung ||
    SIMBOL_MATA_UANG.test(sisa) ||
    teksLiteral.some((x) => NAMA_MATA_UANG.test(x.trim()) || SIMBOL_MATA_UANG.test(x));
  if (adaMataUang) return UMUM_DENGAN('mata_uang');
  return UMUM;
}

const UMUM_DENGAN = (gaya: GayaSel): Format => ({ gaya, berlalu: false });

/** Bagian sebelum `;` pertama yang tidak berada di dalam tanda kutip atau kurung siku. */
function bagianPertama(format: string): string {
  let dalamKutip = false;
  let dalamKurung = false;
  for (let i = 0; i < format.length; i++) {
    const c = format[i];
    if (c === '"') dalamKutip = !dalamKutip;
    else if (dalamKutip) continue;
    else if (c === '\\') i++;
    else if (c === '[') dalamKurung = true;
    else if (c === ']') dalamKurung = false;
    else if (c === ';' && !dalamKurung) return format.slice(0, i);
  }
  return format;
}
