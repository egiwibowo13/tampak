// Membuat lima fixture di /fixtures beserta file .harapan.json. Jalankan ulang kapan saja, hasilnya
// sama karena semua acak memakai seed tetap:
//
//   node packages/excel/scripts/buat-fixture.ts
//
// Semua nama, usaha, dan nomor telepon di sini karangan. Nilai yang diharapkan dihitung dari model
// data di skrip ini, bukan dari hasil `readWorkbook`, supaya tes membuktikan sesuatu.

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'fixtures');

// ---------------------------------------------------------------------------------------------
// Acak dengan seed

function acak(seed: number) {
  let a = seed >>> 0;
  const berikut = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    berikut,
    bulat: (min: number, maks: number) => min + Math.floor(berikut() * (maks - min + 1)),
    pilih: <T>(daftar: readonly T[]): T => daftar[Math.floor(berikut() * daftar.length)] as T,
  };
}

// ---------------------------------------------------------------------------------------------
// Model sel

type Gaya = 'umum' | 'tanggal' | 'jam' | 'mata_uang' | 'persen' | 'galat';
type Nilai = string | number | boolean | null;
type Sel = {
  v: Nilai;
  g: Gaya;
  t: 's' | 'n' | 'e' | 'b';
  ws?: number | string;
  z?: string;
  f?: string;
};
type Kisi = (Sel | null)[][];

const FORMAT_RP = '_("Rp"* #,##0_);_("Rp"* \\(#,##0\\);_("Rp"* "-"_);_(@_)';
const KODE_GALAT: Record<string, number> = {
  '#NULL!': 0,
  '#DIV/0!': 7,
  '#VALUE!': 15,
  '#REF!': 23,
  '#NAME?': 29,
  '#NUM!': 36,
  '#N/A': 42,
};

const teks = (v: string): Sel => ({ v, g: 'umum', t: 's' });
const angka = (v: number, z = 'General'): Sel => ({ v, g: 'umum', t: 'n', ws: v, z });
const uang = (v: number, z = FORMAT_RP): Sel => ({ v, g: 'mata_uang', t: 'n', ws: v, z });
const persen = (v: number): Sel => ({ v, g: 'persen', t: 'n', ws: v, z: '0%' });
const galat = (kode: string): Sel => ({
  v: null,
  g: 'galat',
  t: 'e',
  ws: KODE_GALAT[kode] as number,
});
const dengan = (s: Sel, f: string): Sel => ({ ...s, f });

const HARI = 86_400_000;
const serialTanggal = (iso: string, date1904 = false) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const awal = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return (Date.UTC(y, m - 1, d) - awal) / HARI;
};
const tanggal = (iso: string, z = 'dd/mm/yyyy'): Sel => ({
  v: iso,
  g: 'tanggal',
  t: 'n',
  ws: serialTanggal(iso),
  z,
});
const jam = (hhmm: string, z = 'hh:mm'): Sel => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return { v: hhmm, g: 'jam', t: 'n', ws: (h * 60 + m) / 1440, z };
};

const tambahHari = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * HARI).toISOString().slice(0, 10);
const hariMinggu = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

// ---------------------------------------------------------------------------------------------
// Penulisan

type Gabung = { s: { r: number; c: number }; e: { r: number; c: number } };

function buatSheet(kisi: Kisi, gabung: Gabung[] = [], refPalsu?: string): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  let maksR = 0;
  let maksC = 0;
  kisi.forEach((baris, r) => {
    baris.forEach((s, c) => {
      if (!s) return;
      const sel: XLSX.CellObject =
        s.t === 'e'
          ? { t: 'e', v: s.ws as number }
          : s.t === 's'
            ? { t: 's', v: s.v as string }
            : { t: s.t, v: s.ws as number, z: s.z };
      if (s.f) sel.f = s.f;
      ws[XLSX.utils.encode_cell({ r, c })] = sel;
      maksR = Math.max(maksR, r);
      maksC = Math.max(maksC, c);
    });
  });
  ws['!ref'] =
    refPalsu ?? XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maksR, c: maksC } });
  if (gabung.length) ws['!merges'] = gabung;
  return ws;
}

function tulisBuku(
  nama: string,
  jenis: XLSX.BookType,
  sheet: { nama: string; ws: XLSX.WorkSheet; sembunyi?: boolean }[],
) {
  const wb = XLSX.utils.book_new();
  for (const s of sheet) XLSX.utils.book_append_sheet(wb, s.ws, s.nama);
  wb.Workbook = { Sheets: sheet.map((s) => ({ Hidden: s.sembunyi ? 1 : 0 })) };
  const data = XLSX.write(wb, { type: 'buffer', bookType: jenis, compression: true }) as Uint8Array;
  writeFileSync(join(FOLDER, nama), data);
}

// ---------------------------------------------------------------------------------------------
// Nilai yang diharapkan

type SheetHarapan = {
  nama: string;
  indeks: number;
  tersembunyi: boolean;
  jumlah_baris: number;
  gabungan: string[];
  sel_awal: Nilai[][];
  gaya_awal: (Gaya | null)[][];
  sel_akhir: { mulai_baris: number; sel: Nilai[][]; gaya: (Gaya | null)[][] };
  sidik: string;
};

function ringkas(kisi: Kisi) {
  const sel: Nilai[][] = [];
  const gaya: (Gaya | null)[][] = [];
  for (const baris of kisi) {
    const v = baris.map((s) => (s ? s.v : null));
    const g = baris.map((s) => (s ? s.g : null));
    while (v.length && g[g.length - 1] === null) {
      v.pop();
      g.pop();
    }
    sel.push(v);
    gaya.push(g);
  }
  while (sel.length && sel[sel.length - 1]?.length === 0) {
    sel.pop();
    gaya.pop();
  }
  return { sel, gaya };
}

function harapanSheet(
  nama: string,
  indeks: number,
  tersembunyi: boolean,
  kisi: Kisi,
  gabung: Gabung[] = [],
  awal = 12,
): SheetHarapan {
  const { sel, gaya } = ringkas(kisi);
  const akhir = Math.max(0, sel.length - 3);
  return {
    nama,
    indeks,
    tersembunyi,
    jumlah_baris: sel.length,
    gabungan: gabung.map((g) => XLSX.utils.encode_range(g)),
    sel_awal: sel.slice(0, awal),
    gaya_awal: gaya.slice(0, awal),
    sel_akhir: { mulai_baris: akhir + 1, sel: sel.slice(akhir), gaya: gaya.slice(akhir) },
    sidik: createHash('sha256').update(JSON.stringify({ sel, gaya })).digest('hex'),
  };
}

function tulisHarapan(berkas: string, isi: object) {
  writeFileSync(
    join(FOLDER, `${berkas.replace(/\.[^.]+$/, '')}.harapan.json`),
    `${JSON.stringify(isi, null, 2)}\n`,
  );
}

// ---------------------------------------------------------------------------------------------
// Data karangan

const NAMA_DEPAN = [
  'Ratna',
  'Dewi',
  'Agus',
  'Budi',
  'Siti',
  'Joko',
  'Wawan',
  'Lestari',
  'Hendra',
  'Maya',
  'Putri',
  'Rizky',
  'Yuni',
  'Dimas',
  'Nia',
  'Fajar',
];
const NAMA_BELAKANG = [
  'Santoso',
  'Wijaya',
  'Lubis',
  'Pratama',
  'Hartono',
  'Nasution',
  'Kusuma',
  'Siregar',
  'Permata',
  'Setiawan',
  'Rahman',
  'Halim',
];
const namaOrang = (r: ReturnType<typeof acak>) =>
  `${r.pilih(NAMA_DEPAN)} ${r.pilih(NAMA_BELAKANG)}`;

// ---------------------------------------------------------------------------------------------
// 1. Rapi

function rapiPenjualan() {
  const r = acak(20261201);
  const produk = [
    ['KP-001', 'Kopi Susu Gula Aren', 18000],
    ['KP-002', 'Americano', 15000],
    ['KP-003', 'Teh Tarik', 14000],
    ['MK-010', 'Roti Bakar Cokelat', 22000],
    ['MK-011', 'Nasi Goreng Kampung', 28000],
    ['MK-012', 'Mie Kuah Pedas', 25000],
    ['SN-100', 'Kentang Goreng', 16000],
    ['P0012', 'Paket Hemat Berdua', 45000],
  ] as const;
  const kisi: Kisi = [['Tanggal', 'Kode', 'Produk', 'Qty', 'Harga', 'Diskon', 'Total'].map(teks)];
  let total = 0;
  for (let i = 0; i < 300; i++) {
    const tgl = tambahHari('2026-09-01', Math.min(89, Math.floor(i / 3.4)));
    const [kode, nama, harga] = r.pilih(produk);
    const qty = r.bulat(1, hariMinggu(tgl) === 0 || hariMinggu(tgl) === 6 ? 8 : 4);
    const diskon = i === 117 ? 0 : r.pilih([0, 0, 0, 0.05, 0.1]);
    const jumlah = Math.round(qty * harga * (1 - diskon));
    total += jumlah;
    const n = i + 2;
    kisi.push([
      tanggal(tgl),
      teks(kode),
      teks(nama),
      angka(qty),
      uang(harga),
      // Satu baris tanpa diskon sama sekali: sel kosong, bukan nol.
      i === 117 ? null : persen(diskon),
      dengan(uang(jumlah, '"Rp" #,##0'), `ROUND(D${n}*E${n}*(1-F${n}),0)`),
    ]);
  }
  const ws = buatSheet(kisi, [], 'A1:J400');
  tulisBuku('rapi-penjualan.xlsx', 'xlsx', [{ nama: 'Penjualan', ws }]);

  const kolom = [
    ['A', 'Tanggal', 'tanggal'],
    ['B', 'Kode', 'teks'],
    ['C', 'Produk', 'teks'],
    ['D', 'Qty', 'angka'],
    ['E', 'Harga', 'rupiah'],
    ['F', 'Diskon', 'persen'],
    ['G', 'Total', 'rupiah'],
  ].map(([kolom_asli, nama_asli, tipe]) => ({ kolom_asli, nama_asli, tipe }));
  tulisHarapan('rapi-penjualan.xlsx', {
    versi: 1,
    berkas: 'rapi-penjualan.xlsx',
    jenis: 'xlsx',
    pola: 'Tabel rapi mulai A1, satu baris judul, rumus dengan hasil tersimpan, format tanggal dan Rupiah, kode berawalan nol, !ref jauh lebih besar dari isi',
    catatan: [
      '!ref di file adalah A1:J400, isi sebenarnya A1:G301',
      'Total adalah rumus ROUND(D*E*(1-F)): yang dibaca hasil terakhirnya',
      `Jumlah seluruh Total: ${total}`,
    ],
    bacaan: { sheet: [harapanSheet('Penjualan', 0, false, kisi)] },
    deteksi: {
      sheet_utama: 'Penjualan',
      area: 'A1:G301',
      baris_judul: 1,
      jumlah_baris_judul: 1,
      jumlah_baris_data: 300,
      kolom,
      dibuang: [],
    },
  });
}

// ---------------------------------------------------------------------------------------------
// 2. Judul laporan, sel merge, subtotal

function laporanSubtotal() {
  const r = acak(20261202);
  const katalog: Record<string, [string, number][]> = {
    Sembako: [
      ['Beras 5 kg', 68000],
      ['Minyak Goreng 2 L', 38000],
      ['Gula Pasir 1 kg', 17000],
    ],
    Minuman: [
      ['Teh Botol', 6500],
      ['Air Mineral 600 ml', 4000],
      ['Susu UHT', 7500],
    ],
    'Perawatan Diri': [
      ['Total Care Shampoo', 24500],
      ['Sabun Mandi', 5500],
      ['Pasta Gigi', 12500],
    ],
  };
  const kisi: Kisi = [];
  const gabung: Gabung[] = [];
  const kosong = (): (Sel | null)[] => [null, null, null, null, null, null];
  const judul = (t: string) => {
    const b = kosong();
    b[0] = teks(t);
    gabung.push({ s: { r: kisi.length, c: 0 }, e: { r: kisi.length, c: 5 } });
    kisi.push(b);
  };
  judul('LAPORAN PENJUALAN MINGGUAN');
  judul('Warung Sembako Harapan Baru');
  judul('Periode 1 sampai 14 November 2026');
  kisi.push(kosong());
  kisi.push(['Produk', 'Kategori', 'Tanggal', 'Qty', 'Harga Satuan', 'Jumlah'].map(teks));
  const barisJudul = kisi.length; // nomor baris Excel
  const dibuang: { baris: number; alasan: string }[] = [];
  let barisData = 0;
  let totalBesar = 0;
  const subtotalRef: string[] = [];
  const catatanHarga: string[] = [];

  for (let minggu = 0; minggu < 2; minggu++) {
    const awalBlok = kisi.length;
    for (const [kategori, daftar] of Object.entries(katalog)) {
      const awalKat = kisi.length;
      const banyak = r.bulat(2, 4);
      for (let i = 0; i < banyak; i++) {
        const [nama, harga] = r.pilih(daftar);
        const tgl = tambahHari('2026-11-01', minggu * 7 + r.bulat(0, 6));
        const qty = r.bulat(1, 12);
        const n = kisi.length + 1;
        const hargaSel =
          // Satu sel harga diketik sebagai teks: tetap teks saat dibaca.
          minggu === 1 && kategori === 'Minuman' && i === 0
            ? teks(`Rp ${String(harga).replace(/\B(?=(\d{3})+(?!\d))/g, '.')},-`)
            : uang(harga);
        if (hargaSel.t === 's') catatanHarga.push(`F${n}`);
        kisi.push([
          teks(nama),
          i === 0 ? teks(kategori) : null,
          tanggal(tgl, 'd mmmm yyyy'),
          angka(qty),
          hargaSel,
          hargaSel.t === 's' ? uang(qty * harga) : dengan(uang(qty * harga), `D${n}*E${n}`),
        ]);
        barisData++;
        totalBesar += qty * harga;
      }
      if (banyak > 1) {
        gabung.push({ s: { r: awalKat, c: 1 }, e: { r: kisi.length - 1, c: 1 } });
      }
    }
    // Subtotal per minggu: label di kolom pertama, hanya kolom Jumlah yang terisi.
    const dari = awalBlok + 1;
    const sampai = kisi.length;
    let jumlah = 0;
    for (let i = awalBlok; i < kisi.length; i++) jumlah += (kisi[i]?.[5]?.v as number) ?? 0;
    const b = kosong();
    b[0] = teks(`Total Minggu ${minggu + 1}`);
    b[5] = dengan(uang(jumlah), `SUM(F${dari}:F${sampai})`);
    kisi.push(b);
    subtotalRef.push(`F${kisi.length}`);
    dibuang.push({ baris: kisi.length, alasan: 'total' });
    kisi.push(kosong());
    dibuang.push({ baris: kisi.length, alasan: 'kosong' });
  }
  const b = kosong();
  b[0] = teks('TOTAL');
  b[5] = dengan(uang(totalBesar), `${subtotalRef.join('+')}`);
  kisi.push(b);
  dibuang.push({ baris: kisi.length, alasan: 'total' });
  kisi.push(kosong());
  const c = kosong();
  c[0] = teks('Dicetak oleh: Admin Toko, 15/11/2026');
  kisi.push(c);
  dibuang.push({ baris: kisi.length, alasan: 'catatan' });

  const ws = buatSheet(kisi, gabung);
  tulisBuku('laporan-judul-subtotal.xlsx', 'xlsx', [{ nama: 'Laporan', ws }]);

  tulisHarapan('laporan-judul-subtotal.xlsx', {
    versi: 1,
    berkas: 'laporan-judul-subtotal.xlsx',
    jenis: 'xlsx',
    pola: 'Tiga baris judul laporan dengan sel merge, baris kosong, subtotal per minggu, total besar, catatan di bawah, kategori yang digabung ke bawah, produk bernama "Total Care Shampoo", satu harga diketik sebagai teks',
    catatan: [
      'Sel merge hanya berisi nilai di kiri atas, readWorkbook tidak menyebarkannya',
      `Harga yang diketik sebagai teks: ${catatanHarga.join(', ')}`,
      'Baris "Total Care Shampoo" adalah produk, bukan total',
      'Jumlah pada baris dengan harga teks diketik sebagai angka biasa, bukan rumus',
    ],
    bacaan: { sheet: [harapanSheet('Laporan', 0, false, kisi, gabung, 20)] },
    deteksi: {
      sheet_utama: 'Laporan',
      baris_judul: barisJudul,
      jumlah_baris_judul: 1,
      jumlah_baris_data: barisData,
      kolom: [
        { kolom_asli: 'A', nama_asli: 'Produk', tipe: 'teks' },
        { kolom_asli: 'B', nama_asli: 'Kategori', tipe: 'teks' },
        { kolom_asli: 'C', nama_asli: 'Tanggal', tipe: 'tanggal' },
        { kolom_asli: 'D', nama_asli: 'Qty', tipe: 'angka' },
        { kolom_asli: 'E', nama_asli: 'Harga Satuan', tipe: 'rupiah' },
        { kolom_asli: 'F', nama_asli: 'Jumlah', tipe: 'rupiah' },
      ],
      dibuang,
      catatan: 'Kategori kosong di bawah sel merge harus diisi dari atas oleh deteksi',
    },
  });
}

// ---------------------------------------------------------------------------------------------
// 3. CSV titik koma, Windows 1252, angka Indonesia

const WIN1252: Record<string, number> = {
  '€': 0x80,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '–': 0x96,
  '—': 0x97,
};
function kodeWindows1252(t: string): Uint8Array {
  const out: number[] = [];
  for (const ch of t) {
    const k = ch.codePointAt(0) as number;
    if (k < 0x80 || (k >= 0xa0 && k <= 0xff)) out.push(k);
    else if (WIN1252[ch] !== undefined) out.push(WIN1252[ch] as number);
    else throw new Error(`Karakter ${ch} tidak ada di Windows 1252`);
  }
  return Uint8Array.from(out);
}

const ribuan = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const kutip = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

function csvTitikKoma() {
  const r = acak(20261203);
  const produk = [
    ['Kopi Café Senja', 35000],
    ['Es Teh – Jumbo', 12000],
    ['Rendang — porsi spesial', 58000],
    ['Beras Pandan Wangi (kg)', 14500],
    ['Telur Ayam (kg)', 31000],
    ['Cabai Rawit (kg)', 62000],
    ['Paket Catering Kantor', 1500000],
  ] as const;
  const kepala = [
    'Tanggal',
    'Nama Pelanggan',
    'Telepon',
    'Produk',
    'Qty',
    'Harga',
    'Total',
    'Keterangan',
  ];
  const baris: string[][] = [kepala];
  for (let i = 0; i < 120; i++) {
    // Hari lebih dari 12 muncul, jadi bacaannya jelas hari/bulan/tahun.
    const tgl = tambahHari('2026-10-01', Math.floor(i / 2.6));
    const [y, m, d] = tgl.split('-') as [string, string, string];
    const [nama, harga] = r.pilih(produk);
    const berat = /\(kg\)/.test(nama);
    const qty = berat ? r.bulat(2, 40) / 2 : r.bulat(1, 6);
    const qtyTeks = String(qty).replace('.', ',');
    const retur = i % 37 === 36;
    const total = qty * harga * (retur ? -1 : 1);
    const totalTeks = retur
      ? `(${ribuan(Math.abs(total))})`
      : i % 11 === 5
        ? `Rp ${ribuan(total)},-`
        : ribuan(total);
    const hargaTeks = i % 11 === 5 ? `Rp ${ribuan(harga)},-` : ribuan(harga);
    const telepon = i % 9 === 4 ? '' : `0812000${String(10000 + r.bulat(0, 89999))}`;
    const ket =
      i === 20
        ? 'Kirim ke gudang; lantai 2'
        : i === 21
          ? 'Pesan: "jangan pakai plastik"\nkirim sore'
          : i === 22
            ? '   '
            : '';
    baris.push([`${d}/${m}/${y}`, namaOrang(r), telepon, nama, qtyTeks, hargaTeks, totalTeks, ket]);
  }
  const teksCsv = `${baris.map((b) => b.map(kutip).join(';')).join('\r\n')}\r\n`;
  writeFileSync(join(FOLDER, 'csv-titik-koma.csv'), kodeWindows1252(teksCsv));

  const kisi: Kisi = baris.map((b) => b.map((v) => (v.trim() === '' ? null : teks(v))));
  tulisHarapan('csv-titik-koma.csv', {
    versi: 1,
    berkas: 'csv-titik-koma.csv',
    jenis: 'csv',
    pola: 'CSV pemisah titik koma, penyandian Windows 1252 (é, tanda pisah), angka "1.500.000", "Rp 980.000,-", "(500.000)", Qty "12,5", telepon berawalan 0, tanggal hari/bulan/tahun, sel dengan tanda kutip dan baris baru',
    catatan: [
      'Semua sel tetap teks mentah, gaya umum, sel kosong atau hanya spasi menjadi null',
      'Total negatif ditulis (1.500.000) pada baris retur',
    ],
    bacaan: { sheet: [harapanSheet('Sheet1', 0, false, kisi)] },
    deteksi: {
      sheet_utama: 'Sheet1',
      baris_judul: 1,
      jumlah_baris_judul: 1,
      jumlah_baris_data: 120,
      kolom: [
        {
          kolom_asli: 'A',
          nama_asli: 'Tanggal',
          tipe: 'tanggal',
          format_teks: { urutan_tanggal: 'hari_dulu' },
        },
        { kolom_asli: 'B', nama_asli: 'Nama Pelanggan', tipe: 'teks' },
        { kolom_asli: 'C', nama_asli: 'Telepon', tipe: 'teks' },
        { kolom_asli: 'D', nama_asli: 'Produk', tipe: 'teks' },
        { kolom_asli: 'E', nama_asli: 'Qty', tipe: 'angka', format_teks: { desimal: ',' } },
        { kolom_asli: 'F', nama_asli: 'Harga', tipe: 'rupiah', format_teks: { desimal: ',' } },
        { kolom_asli: 'G', nama_asli: 'Total', tipe: 'rupiah', format_teks: { desimal: ',' } },
        { kolom_asli: 'H', nama_asli: 'Keterangan', tipe: 'teks' },
      ],
      dibuang: [],
    },
  });
}

// ---------------------------------------------------------------------------------------------
// 4. .xls lama (BIFF8): buku kas

function xlsKas() {
  const r = acak(20261204);
  const kisi: Kisi = [
    ['Tanggal', 'Jam', 'Keterangan', 'Masuk', 'Keluar', 'Persen Keluar'].map(teks),
  ];
  const keterangan = [
    ['Penjualan tunai', 'masuk'],
    ['Penjualan QRIS', 'masuk'],
    ['Beli bahan baku', 'keluar'],
    ['Bayar listrik', 'keluar'],
    ['Gaji karyawan', 'keluar'],
    ['Ongkos kirim', 'keluar'],
    ['Setoran bank', 'keluar'],
  ] as const;
  let kesalahan = 0;
  for (let i = 0; i < 150; i++) {
    const tgl = tambahHari('2026-10-01', Math.floor(i / 2.5));
    const [ket, arah] = r.pilih(keterangan);
    const nominal = r.bulat(20, 4000) * 500;
    const masuk = arah === 'masuk' ? nominal : 0;
    const keluar = arah === 'keluar' ? nominal : 0;
    const jamTeks = `${String(r.bulat(7, 21)).padStart(2, '0')}:${String(r.pilih([0, 5, 15, 30, 45])).padStart(2, '0')}`;
    const adaGalat = masuk === 0;
    if (adaGalat) kesalahan++;
    kisi.push([
      tanggal(tgl),
      jam(jamTeks, 'h:mm'),
      teks(ket),
      uang(masuk, '"Rp" #,##0'),
      uang(keluar, '"Rp" #,##0'),
      // Keluar / Masuk: masuk 0 menghasilkan #DIV/0!
      adaGalat ? galat('#DIV/0!') : persen(Math.round((keluar / masuk) * 100) / 100),
    ]);
  }
  const ws = buatSheet(kisi);
  tulisBuku('xls-lama-kas.xls', 'biff8', [{ nama: 'Kas', ws }]);

  tulisHarapan('xls-lama-kas.xls', {
    versi: 1,
    berkas: 'xls-lama-kas.xls',
    jenis: 'xls',
    pola: 'Format .xls lama (BIFF8): tanggal, jam h:mm, Rupiah, persen, dan sel galat #DIV/0! yang harus menjadi null bergaya galat',
    catatan: [`Jumlah sel galat: ${kesalahan}`],
    bacaan: { sheet: [harapanSheet('Kas', 0, false, kisi)] },
    deteksi: {
      sheet_utama: 'Kas',
      baris_judul: 1,
      jumlah_baris_judul: 1,
      jumlah_baris_data: 150,
      kolom: [
        { kolom_asli: 'A', nama_asli: 'Tanggal', tipe: 'tanggal' },
        {
          kolom_asli: 'B',
          nama_asli: 'Jam',
          tipe: 'teks',
          catatan: 'Tidak ada tipe jam di kontrak, nilainya HH:MM',
        },
        { kolom_asli: 'C', nama_asli: 'Keterangan', tipe: 'teks' },
        { kolom_asli: 'D', nama_asli: 'Masuk', tipe: 'rupiah' },
        { kolom_asli: 'E', nama_asli: 'Keluar', tipe: 'rupiah' },
        { kolom_asli: 'F', nama_asli: 'Persen Keluar', tipe: 'persen' },
      ],
      dibuang: [],
    },
  });
}

// ---------------------------------------------------------------------------------------------
// 5. Banyak sheet, satu atau lebih tersembunyi

function bukuBanyakSheet() {
  const r = acak(20261205);
  const pegawai = Array.from({ length: 8 }, () => namaOrang(r));
  const unik = [...new Set(pegawai)];

  // Absensi
  const absensi: Kisi = [['Nama', 'Tanggal', 'Jam Masuk', 'Jam Pulang', 'Status'].map(teks)];
  const hadirPer = new Map<string, number>();
  let jumlahBaris = 0;
  for (let hari = 0; hari < 20; hari++) {
    const tgl = tambahHari('2026-11-02', hari + Math.floor(hari / 5) * 2);
    for (const nama of unik) {
      const status = r.pilih(['Hadir', 'Hadir', 'Hadir', 'Hadir', 'Hadir', 'Izin', 'Sakit']);
      jumlahBaris++;
      const hadir = status === 'Hadir';
      if (hadir) hadirPer.set(nama, (hadirPer.get(nama) ?? 0) + 1);
      const masuk = `0${r.bulat(7, 8)}:${String(r.bulat(0, 59)).padStart(2, '0')}`;
      const pulang = `${r.bulat(16, 18)}:${String(r.bulat(0, 59)).padStart(2, '0')}`;
      absensi.push([
        teks(nama),
        tanggal(tgl, 'dd/mm/yyyy'),
        hadir ? jam(masuk) : null,
        hadir ? jam(pulang) : null,
        teks(status),
      ]);
    }
  }

  // Ringkasan
  const ringkasan: Kisi = [];
  const gabungR: Gabung[] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
  ringkasan.push([teks('Ringkasan Absensi November 2026'), null, null]);
  ringkasan.push([null, null, null]);
  ringkasan.push(['Nama', 'Hari Hadir', 'Kehadiran'].map(teks));
  for (const nama of unik) {
    const n = ringkasan.length + 1;
    const hadir = hadirPer.get(nama) ?? 0;
    ringkasan.push([
      teks(nama),
      dengan(angka(hadir), `COUNTIFS(Absensi!A:A,A${n},Absensi!E:E,"Hadir")`),
      dengan(persen(Math.round((hadir / 20) * 100) / 100), `B${n}/20`),
    ]);
  }

  // Sheet tersembunyi: sisa rekap bulan lalu dan catatan
  const lama: Kisi = [['Nama', 'Bulan', 'Hari Hadir'].map(teks)];
  for (const nama of unik.slice(0, 5))
    lama.push([teks(nama), teks('Oktober 2026'), angka(r.bulat(15, 22))]);
  const catatan: Kisi = [[teks('Catatan pribadi pemilik')], [teks('Jangan dibagikan ke karyawan')]];

  tulisBuku('buku-banyak-sheet.xlsx', 'xlsx', [
    { nama: 'Ringkasan', ws: buatSheet(ringkasan, gabungR) },
    { nama: 'Absensi', ws: buatSheet(absensi) },
    { nama: 'Rekap Lama', ws: buatSheet(lama), sembunyi: true },
    { nama: 'Catatan', ws: buatSheet(catatan), sembunyi: true },
  ]);

  tulisHarapan('buku-banyak-sheet.xlsx', {
    versi: 1,
    berkas: 'buku-banyak-sheet.xlsx',
    jenis: 'xlsx',
    pola: 'Empat sheet: ringkasan berjudul merge dengan rumus lintas sheet, absensi dengan jam HH:MM dan sel jam kosong saat izin atau sakit, dua sheet tersembunyi',
    catatan: [
      'Sheet tersembunyi tetap dikembalikan dengan tersembunyi true',
      'Tabel yang dipakai deteksi adalah Absensi, bukan sheet pertama',
    ],
    bacaan: {
      sheet: [
        harapanSheet('Ringkasan', 0, false, ringkasan, gabungR),
        harapanSheet('Absensi', 1, false, absensi),
        harapanSheet('Rekap Lama', 2, true, lama),
        harapanSheet('Catatan', 3, true, catatan),
      ],
    },
    deteksi: {
      sheet_utama: 'Absensi',
      baris_judul: 1,
      jumlah_baris_judul: 1,
      jumlah_baris_data: jumlahBaris,
      kolom: [
        { kolom_asli: 'A', nama_asli: 'Nama', tipe: 'teks' },
        { kolom_asli: 'B', nama_asli: 'Tanggal', tipe: 'tanggal' },
        { kolom_asli: 'C', nama_asli: 'Jam Masuk', tipe: 'teks' },
        { kolom_asli: 'D', nama_asli: 'Jam Pulang', tipe: 'teks' },
        { kolom_asli: 'E', nama_asli: 'Status', tipe: 'teks' },
      ],
      dibuang: [],
    },
  });
}

mkdirSync(FOLDER, { recursive: true });
rapiPenjualan();
laporanSubtotal();
csvTitikKoma();
xlsKas();
bukuBanyakSheet();
console.log(`Fixture dibuat di ${FOLDER}`);
