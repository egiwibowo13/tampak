export type Pemisah = ';' | ',' | '\t';

const KANDIDAT: readonly Pemisah[] = [';', ',', '\t'];

export type HasilCsv = { pemisah: Pemisah; baris: string[][] };

/**
 * Teks CSV menjadi baris dan sel, semuanya teks mentah. Tidak ada angka atau tanggal yang diurai,
 * jadi "0812..." dan "05/11/2026" tetap seperti yang tertulis.
 */
export function uraiCsv(teks: string): HasilCsv {
  let isi = teks.charCodeAt(0) === 0xfeff ? teks.slice(1) : teks;
  let pemisah: Pemisah | null = null;

  // Excel kadang menulis "sep=;" di baris pertama.
  const sep = /^sep=([;,\t])\r?\n/i.exec(isi);
  if (sep) {
    pemisah = sep[1] as Pemisah;
    isi = isi.slice(sep[0].length);
  }
  pemisah ??= tebakPemisah(isi);
  return { pemisah, baris: uraiRekaman(isi, pemisah, Number.POSITIVE_INFINITY) };
}

/**
 * Pemisah yang paling konsisten: banyak baris dengan jumlah kolom sama (lebih dari satu).
 * Tanda koma desimal di file `;` tidak menang karena jumlahnya berubah dari baris ke baris.
 */
export function tebakPemisah(teks: string): Pemisah {
  const contoh = uraiPotongan(teks);
  let terbaik: Pemisah = ',';
  let skorTerbaik = 0;
  let kolomTerbaik = 0;
  for (const p of KANDIDAT) {
    const rekaman = uraiRekaman(contoh, p, 200);
    const hitung = new Map<number, number>();
    for (const r of rekaman)
      if (r.length > 1) hitung.set(r.length, (hitung.get(r.length) ?? 0) + 1);
    let modus = 0;
    let skor = 0;
    for (const [kolom, jumlah] of hitung) {
      if (jumlah > skor || (jumlah === skor && kolom > modus)) {
        skor = jumlah;
        modus = kolom;
      }
    }
    if (skor > skorTerbaik || (skor === skorTerbaik && skor > 0 && modus > kolomTerbaik)) {
      terbaik = p;
      skorTerbaik = skor;
      kolomTerbaik = modus;
    }
  }
  return terbaik;
}

/** Potongan awal untuk menebak, dipotong di batas baris supaya kutip tidak terbelah. */
function uraiPotongan(teks: string): string {
  if (teks.length <= 200_000) return teks;
  const potong = teks.lastIndexOf('\n', 200_000);
  return teks.slice(0, potong > 0 ? potong : 200_000);
}

function uraiRekaman(teks: string, pemisah: string, maks: number): string[][] {
  const hasil: string[][] = [];
  const n = teks.length;
  let i = 0;
  let baris: string[] = [];

  while (i < n && hasil.length < maks) {
    // Awal sel.
    let nilai: string;
    if (teks[i] === '"') {
      let j = i + 1;
      let buf = '';
      for (;;) {
        const k = teks.indexOf('"', j);
        if (k === -1) {
          buf += teks.slice(j);
          j = n;
          break;
        }
        buf += teks.slice(j, k);
        if (teks[k + 1] === '"') {
          buf += '"';
          j = k + 2;
        } else {
          j = k + 1;
          break;
        }
      }
      // Sisa karakter setelah kutip penutup sampai pemisah atau akhir baris ikut sel ini.
      let k = j;
      while (k < n && teks[k] !== pemisah && teks[k] !== '\n' && teks[k] !== '\r') k++;
      nilai = buf + teks.slice(j, k);
      i = k;
    } else {
      let k = i;
      while (k < n && teks[k] !== pemisah && teks[k] !== '\n' && teks[k] !== '\r') k++;
      nilai = teks.slice(i, k);
      i = k;
    }
    baris.push(nilai);

    const c = teks[i];
    if (c === pemisah) {
      i++;
      if (i >= n) baris.push('');
    } else {
      if (c === '\r' && teks[i + 1] === '\n') i += 2;
      else i++;
      hasil.push(baris);
      baris = [];
    }
  }
  if (baris.length > 0 && hasil.length < maks) hasil.push(baris);
  return hasil;
}
