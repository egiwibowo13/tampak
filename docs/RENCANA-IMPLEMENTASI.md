# Rencana Implementasi Tampak

Excel jadi dashboard. Open source, untuk orang yang tidak bisa coding.

Dokumen ini adalah acuan implementasi. Sesuai cara kerja yang disepakati, semua hal di bagian **Keputusan Terbuka** (bagian 15) diselesaikan dulu sebelum coding dimulai.

---

## 1. Tujuan dan Batasan

### 1.1 Tujuan utama
Orang yang sama sekali tidak paham coding bisa memakai Tampak hanya dengan **1 sampai 2 langkah**:
1. Buka website Tampak, lalu masuk dengan Google atau link email
2. (Opsional) Tempel API key AI

Setelah itu: upload Excel, cek data, konfirmasi, dashboard jadi.

### 1.2 Prinsip produk
- **Tanpa setup teknis.** Tidak ada instalasi, Docker, database, atau terminal.
- **Login tanpa kata sandi.** Masuk dengan Google atau link lewat email.
- **Data tersimpan aman di server** (Supabase), bisa dibuka dari perangkat mana pun. Setiap pengguna hanya bisa mengakses datanya sendiri.
- **Pengolahan data di browser.** Server hanya menyimpan, browser yang menghitung, supaya paket gratis cukup.
- **Hosting gratis** di awal: Cloudflare Pages + Supabase paket gratis.
- **AI opsional.** Semua fitur inti jalan tanpa AI. AI memakai API key milik pengguna.
- **Bahasa Indonesia lebih dulu.** Format angka, tanggal, dan Rupiah Indonesia sebagai bawaan.
- **Teks UI:** profesional, mudah dipahami, singkat, tanpa tanda hubung "-".

### 1.3 Di luar cakupan (sengaja tidak dibuat)
- Pengaturan umum (format, zona waktu, bahasa) dan halaman penyimpanan/backup yang rumit
- Kolaborasi beberapa orang di satu dashboard, tim dan hak akses, paket berbayar
- Koneksi ke database atau API eksternal sebagai sumber data (fase lanjut)

---

## 2. Arsitektur

### 2.1 Gambaran besar

```
Browser pengguna (Cloudflare Pages, file statis)
 ├─ UI React
 ├─ Web Worker: baca Excel (SheetJS), deteksi struktur
 ├─ Web Worker: DuckDB WASM (query dashboard dari file Parquet)
 └─ Cache lokal (OPFS): salinan Parquet supaya dashboard cepat dibuka ulang
            │  HTTPS + token login (JWT)
            ▼
Supabase (paket gratis di awal)
 ├─ Auth: Google dan link email (tanpa kata sandi)
 ├─ PostgreSQL + Row Level Security: metadata, dashboard, template, edit baris, share
 ├─ Storage (bucket privat): data per sheet dalam format Parquet, opsional file Excel asli
 └─ Edge Functions
     ├─ ai: buka API key terenkripsi, panggil penyedia AI, kembalikan hasil
     ├─ ai-key: simpan, tes, hapus API key
     └─ share: sajikan dashboard yang dibagikan (hanya baca)
```

### 2.2 Prinsip pembagian kerja
- **Server menyimpan, browser menghitung.** Data disimpan di Storage sebagai Parquet (kecil dan cepat dibaca). Browser mengunduhnya lalu DuckDB WASM menghitung grafik. Server gratis tidak terbebani
- **Rahasia hanya di server.** API key AI tidak pernah kembali ke browser setelah disimpan
- **Isolasi lewat database, bukan lewat kode.** Row Level Security memastikan setiap query hanya melihat baris milik pengguna yang login, walaupun ada bug di frontend

### 2.3 Alur data
1. Pengguna upload Excel. File dibaca di browser, lalu struktur dideteksi
2. Pengguna mengecek dan mengonfirmasi struktur
3. Browser mengubah setiap sheet menjadi file Parquet dengan DuckDB WASM
4. Parquet diunggah ke Storage di `data/{user_id}/{sheet_id}.parquet`. Metadata disimpan di PostgreSQL
5. Saat dashboard dibuka: Parquet diunduh (atau diambil dari cache OPFS jika versinya sama), lalu grafik dihitung di browser
6. Edit baris dari web disimpan di tabel `row_edits`, digabung saat data dimuat, lalu dipadatkan ke Parquet baru secara berkala

### 2.4 Konsekuensi paket gratis Supabase
| Batas (cek ulang di halaman harga Supabase) | Dampak | Cara menangani |
|---|---|---|
| Database 500 MB | Cukup untuk metadata ribuan pengguna | Data besar tidak disimpan di PostgreSQL, hanya di Storage |
| Storage 1 GB untuk seluruh proyek | Hanya cukup untuk puluhan pengguna aktif | Simpan Parquet (jauh lebih kecil dari Excel), file Excel asli tidak disimpan secara bawaan, kuota per pengguna (misal 30 MB, bisa diatur) |
| Proyek gratis dijeda jika aktivitas database terlalu sedikit selama seminggu | Aplikasi mati sampai dibangunkan | Saat sudah ada pengguna rutin biasanya tidak terjadi. Untuk jaga jaga, pantau email peringatan dari Supabase. Jika pengguna bertambah, naik ke paket Pro |
| Email bawaan Supabase untuk link masuk punya batas kirim rendah | Link masuk bisa tertunda saat ramai | Sambungkan SMTP sendiri (misal Resend paket gratis) |

Batas angka di atas bisa berubah. Cek halaman harga Supabase saat setup.

## 3. Stack Teknis

Semua open source. Pakai versi stabil terbaru saat mulai, lalu kunci versinya di lockfile.

| Bagian | Pilihan | Catatan |
|---|---|---|
| Bahasa | TypeScript (strict) | Frontend dan Edge Functions |
| Build | Vite | |
| Monorepo | pnpm workspaces | |
| Frontend | React | |
| Routing | TanStack Router | |
| Data fetching | TanStack Query | |
| State lokal | Zustand | |
| UI dasar | Tailwind CSS + Radix UI (lewat shadcn/ui) | |
| Web Worker | Comlink | |
| Baca Excel | SheetJS Community Edition | Ikuti cara instal resmi di dokumentasi SheetJS |
| Tulis Excel | ExcelJS | |
| Mesin data | DuckDB WASM | Baca Parquet, query dashboard, buat Parquet saat upload |
| Cache lokal | OPFS | Salinan Parquet per versi |
| Backend | Supabase | Auth, PostgreSQL, Storage, Edge Functions |
| Klien Supabase | `@supabase/supabase-js` | |
| Login | Supabase Auth: Google OAuth + magic link email | Tanpa kata sandi |
| Email | SMTP sendiri lewat Resend (paket gratis) | Untuk link masuk |
| Database | PostgreSQL + Row Level Security | Skema dan kebijakan lewat migrasi SQL |
| Migrasi dan tipe | Supabase CLI (`supabase migration`, `supabase gen types`) | Tipe TypeScript otomatis dari skema |
| Edge Functions | Deno (bawaan Supabase) | Fungsi `ai`, `ai-key`, `share` |
| AI | Vercel AI SDK di Edge Function (`ai`, `@ai-sdk/anthropic`, `@ai-sdk/openai`, `@ai-sdk/google`, `@ai-sdk/openai-compatible`) | Dipanggil dari server, bukan browser. Pastikan jalan di Deno saat fase 0 |
| Enkripsi API key | Web Crypto AES 256 GCM | Lihat bagian 11.5 |
| Validasi | Zod | Di frontend dan Edge Function |
| Grafik | Apache ECharts | |
| Tata letak dashboard | react-grid-layout | |
| Tabel data | TanStack Table + TanStack Virtual | |
| PWA | `vite-plugin-pwa` | Bisa dipasang seperti aplikasi |
| Huruf | Fraunces, Plus Jakarta Sans, JetBrains Mono (OFL) | Dibundel |
| Uji | Vitest, Playwright, pgTAP (uji kebijakan RLS) | |
| CI dan deploy | GitHub Actions: frontend ke Cloudflare Pages, migrasi dan fungsi ke Supabase | |

## 4. Struktur Repo

```
tampak/
├─ apps/
│  ├─ web/                # Aplikasi Tampak (React + Vite + PWA)
│  └─ landing/            # Landing page statis
├─ packages/
│  ├─ core/               # Logika murni: deteksi, pencocokan, spesifikasi widget
│  ├─ excel/              # Baca dan tulis Excel (Web Worker)
│  ├─ data/               # DuckDB WASM, Parquet, cache OPFS, query builder
│  ├─ api/                # Klien Supabase, tipe hasil generate, panggilan Edge Function
│  ├─ templates/          # Template bawaan (JSON), contoh file, sinonim
│  └─ ui/                 # Komponen bersama, token desain, tema Tailwind
├─ supabase/
│  ├─ migrations/         # Skema, RLS, kebijakan Storage (SQL)
│  ├─ functions/
│  │  ├─ ai/
│  │  ├─ ai-key/
│  │  ├─ share/
│  │  └─ _shared/         # crypto.ts, providers.ts, auth.ts, ratelimit.ts
│  ├─ seed.sql            # Template resmi
│  ├─ tests/              # Uji RLS (pgTAP)
│  └─ config.toml
├─ design/
├─ docs/
└─ .github/workflows/
```

## 5. Alur Pengguna dan Rute

| Layar desain | Rute | Keterangan |
|---|---|---|
| Masuk | `/masuk` | Google atau link email. **Desain belum ada** |
| Mulai pertama kali | `/mulai` | Setelah login pertama |
| Upload file | `/upload` | Seret file atau pilih contoh data |
| Cek data, pakai template | `/upload/:importId/cek?tab=template` | Jalur 1 |
| Cek data, struktur sendiri | `/upload/:importId/cek?tab=struktur` | Jalur 2 |
| Rapikan tabel | `/upload/:importId/rapikan/:sheet` | Baris judul, area, subtotal |
| Model data banyak sheet | `/upload/:importId/model` | Hubungan antar sheet (fase 3) |
| Dashboard laporan | `/d/:dashboardId/:pageId?` | Satu atau banyak halaman |
| Dashboard banyak sheet | `/d/:dashboardId/:pageId?` | Rute yang sama, isi berbeda |
| Galeri template | `/template` | Bawaan dan komunitas |
| Pengaturan AI | `/pengaturan/ai` | Tempel API key |
| Pengaturan template | `/pengaturan/template` | Template milikmu, sinonim |
| Tentang | `/pengaturan/tentang` | Versi, bantuan, cadangan data |
| Dashboard yang dibagikan | `/s/:token` | Hanya baca, tanpa login. **Desain belum ada** |
| Landing page | `apps/landing` di domain utama | Aplikasi di `/app` atau subdomain |

Alur utama: **Upload → Cek data → Konfirmasi → Dashboard**.

---

## 6. Model Data

### 6.1 Tabel PostgreSQL
Semua tabel punya `user_id uuid references auth.users` (kecuali disebut lain) dan RLS aktif.

| Tabel | Kolom penting | Fungsi |
|---|---|---|
| `profiles` | id (= auth.users.id), nama, kuota_mb, dibuat_pada | Profil dan kuota |
| `imports` | id, user_id, nama_file, ukuran, status, dibuat_pada | Satu upload |
| `sheets` | id, user_id, import_id, nama, area_tabel, baris_judul, jumlah_baris, storage_path, versi_data, ukuran_bytes | Satu sheet, menunjuk ke file Parquet |
| `columns` | id, sheet_id, kolom_asli, nama_tampil, tipe, peran, cara_hitung, urutan | Struktur kolom |
| `relations` | id, user_id, sheet_asal, kolom_asal, sheet_tujuan, kolom_tujuan | Hubungan antar sheet |
| `dashboards` | id, user_id, judul, dibuat_pada, diubah_pada | Dashboard |
| `pages` | id, dashboard_id, judul, urutan, layout jsonb | Halaman |
| `widgets` | id, page_id, spec jsonb | Grafik atau KPI |
| `row_edits` | id, sheet_id, row_key, aksi, data jsonb, dibuat_pada | Edit dari web, menunggu dipadatkan |
| `templates` | id, user_id (null = template resmi), versi, spec jsonb, sidik_jari | Template |
| `synonyms` | id, user_id (null = resmi), kolom_template, alias | Kamus sinonim |
| `shares` | id, user_id, dashboard_id, token_hash, kedaluwarsa, dibuat_pada, dicabut | Link share hanya baca |
| `ai_keys` | user_id (PK), penyedia, base_url, ciphertext, iv, versi_kunci, empat_terakhir, diperbarui_pada | API key terenkripsi. **Tidak bisa dibaca dari browser** |
| `ai_usage` | id, user_id, fitur, penyedia, token_masuk, token_keluar, dibuat_pada | Catatan pemakaian (tanpa isi data) |

### 6.2 Kebijakan RLS
- Tabel milik pengguna: `using (user_id = auth.uid())` untuk select, insert, update, delete
- Tabel anak (`columns`, `pages`, `widgets`, `row_edits`): dicek lewat pemilik tabel induk
- `templates` dan `synonyms`: baris dengan `user_id is null` bisa dibaca semua pengguna login, hanya bisa diubah lewat migrasi
- `ai_keys`: **tidak ada kebijakan untuk peran `authenticated`**, jadi browser sama sekali tidak bisa membaca atau menulis. Hanya Edge Function dengan service role
- Setiap kebijakan diuji dengan pgTAP: pengguna A tidak bisa membaca atau mengubah data pengguna B

### 6.3 Storage
- Bucket `data` (privat):
  - `data/{user_id}/{sheet_id}/v{versi}.parquet`: data per sheet
  - `data/{user_id}/originals/{import_id}.xlsx`: file Excel asli, hanya jika pengguna mencentang "Simpan file asli"
- Kebijakan Storage: pengguna hanya bisa akses folder yang diawali `user_id` miliknya
- Kuota: dicek sebelum upload (total `ukuran_bytes` milik pengguna dibanding `profiles.kuota_mb`)
- Versi lama Parquet dihapus setelah pemadatan berhasil

### 6.4 Cadangan data
- Pengguna: tombol "Unduh cadangan" di layar Tentang menghasilkan file .zip (metadata JSON + Parquet)
- Admin: paket gratis Supabase tidak menyertakan backup harian. Jadwalkan GitHub Actions mingguan untuk `pg_dump` dan salin isi bucket ke penyimpanan lain (misal Cloudflare R2 paket gratis)

## 7. Pembaca Excel dan Deteksi Struktur (tanpa AI)

### 7.1 Pipeline
1. **Baca file** dengan SheetJS. Ambil nilai sel, tipe sel, format angka, dan sel yang di-merge
2. **Cari area tabel** per sheet: blok sel terisi terbesar yang bersambung
3. **Cari baris judul:** baris dengan skor tertinggi. Skor naik jika selnya berisi teks pendek, unik, dan baris di bawahnya berisi tipe yang konsisten. Judul bertumpuk dua baris digabung ("Penjualan" + "Qty" jadi "Penjualan Qty")
4. **Buang baris non data:** baris kosong, baris berisi kata "total", "subtotal", "jumlah" di kolom pertama, serta baris judul yang berulang
5. **Tebak tipe kolom** dari contoh 200 baris pertama (lihat 7.2)
6. **Tebak peran kolom** (lihat 7.3)
7. **Hitung skor keyakinan** per sheet. Di bawah ambang, langkah Cek data membuka bagian yang perlu dicek
8. **Simpan ke DuckDB** setelah pengguna konfirmasi

### 7.2 Deteksi tipe (format Indonesia lebih dulu)
| Tipe | Aturan |
|---|---|
| Tanggal | Sel bertipe tanggal Excel, atau teks cocok `dd/mm/yyyy`, `dd-mm-yyyy`, `d MMM yyyy`, nama bulan Indonesia (Jan, Feb, Mar, Apr, Mei, Jun, Jul, Agu, Sep, Okt, Nov, Des) |
| Rupiah | Format sel mata uang, atau teks diawali `Rp`, atau nama kolom berisi harga, total, nilai, omzet, biaya |
| Persen | Format sel persen, atau teks diakhiri `%` |
| Angka | Angka murni, termasuk "1.500.000" dan "12,5" (titik ribuan, koma desimal) |
| Kategori | Teks dengan jumlah nilai unik kecil (di bawah sekitar 50, atau di bawah 5% jumlah baris) |
| Teks | Selain itu |

Jika suatu kolom bercampur, misalnya 3 sel harga berupa teks, kolom diberi tanda "Perlu dicek" dan sel yang bermasalah ditunjukkan.

### 7.3 Deteksi peran
| Peran | Aturan tebakan |
|---|---|
| Waktu | Tipe Tanggal |
| Nilai | Tipe Angka, Rupiah, atau Persen, dan bukan kode |
| Kategori | Tipe Kategori, atau teks yang sering berulang |
| Kunci penghubung | Nama berisi kode, id, no, nomor, atau nilainya unik dan muncul juga di sheet lain |
| Tidak dipakai | Kolom kosong lebih dari 90%, atau kolom catatan panjang (ket, keterangan, catatan) |

### 7.4 Batasan file untuk MVP
- Ukuran maksimal 20 MB
- Maksimal 300 ribu baris per file (batas aman memori browser, dinaikkan setelah uji performa)
- Kuota penyimpanan per pengguna bisa diatur (bawaan 30 MB data Parquet)
- File terkunci kata sandi ditolak dengan pesan jelas
- Rumus dibaca sebagai nilai hasil terakhirnya (tidak dihitung ulang)

---

## 8. Template dan Pencocokan

### 8.1 Format file template
Setiap template satu file JSON di `packages/templates/<bidang>/<id>.json`:

```json
{
  "id": "penjualan-harian",
  "versi": 1,
  "nama": "Penjualan harian",
  "bidang": "Penjualan",
  "deskripsi": "Omzet, transaksi, dan produk terlaris per hari.",
  "kolom": [
    { "kunci": "tanggal", "nama": "Tanggal", "tipe": "tanggal", "peran": "waktu", "wajib": true },
    { "kunci": "produk", "nama": "Produk", "tipe": "teks", "peran": "kategori", "wajib": true },
    { "kunci": "kategori", "nama": "Kategori", "tipe": "teks", "peran": "kategori", "wajib": false },
    { "kunci": "qty", "nama": "Qty", "tipe": "angka", "peran": "nilai", "cara_hitung": "jumlah", "wajib": false },
    { "kunci": "total", "nama": "Total", "tipe": "rupiah", "peran": "nilai", "cara_hitung": "jumlah", "wajib": true }
  ],
  "dashboard": {
    "halaman": [
      {
        "judul": "Ringkasan",
        "widget": [
          { "jenis": "kpi", "judul": "Omzet", "nilai": "total", "hitung": "jumlah", "bandingkan": "periode_lalu" },
          { "jenis": "kpi", "judul": "Transaksi", "hitung": "jumlah_baris" },
          { "jenis": "garis", "judul": "Omzet per hari", "x": "tanggal", "y": "total", "hitung": "jumlah" },
          { "jenis": "batang_mendatar", "judul": "Produk terlaris", "x": "produk", "y": "qty", "hitung": "jumlah", "batas": 10 },
          { "jenis": "tabel", "judul": "Data penjualan" }
        ]
      }
    ]
  },
  "contoh_file": "penjualan-harian.xlsx"
}
```

Format ini divalidasi dengan Zod dan didokumentasikan supaya komunitas bisa membuat template tanpa menulis kode.

### 8.2 Kamus sinonim
File `packages/templates/sinonim.json`:

```json
{
  "tanggal": ["tgl", "date", "tanggal transaksi", "tgl trx", "waktu"],
  "produk": ["nama barang", "barang", "item", "nama produk", "produk"],
  "qty": ["jml", "jumlah", "kuantitas", "pcs", "quantity"],
  "total": ["nilai", "total harga", "subtotal", "amount", "omzet"],
  "pelanggan": ["customer", "konsumen", "nama plg", "nama pelanggan"]
}
```

Kamus ini dipakai bersama oleh semua template. Pengguna bisa menambah sinonim sendiri dari layar Pengaturan template.

### 8.3 Algoritma pencocokan kolom
Untuk setiap pasangan (kolom Excel, kolom template), skor dari 0 sampai 100:
1. **Nama sama persis atau ada di sinonim** setelah normalisasi (huruf kecil, tanpa spasi berlebih, tanpa tanda baca): +60
2. **Kemiripan nama** (Jaro Winkler, di atas 0,85): +30
3. **Tipe cocok** (misalnya kolom berisi tanggal ke kolom template Tanggal): +30
4. **Tipe bertentangan:** nilai jadi 0

Lalu pilih pasangan terbaik tanpa ada dua kolom Excel yang dipetakan ke kolom template yang sama.

| Skor | Status di UI |
|---|---|
| 80 ke atas | Cocok otomatis |
| 50 sampai 79 | Perlu dicek |
| Di bawah 50 | Belum dipilih |

Template disarankan jika semua kolom wajib terpetakan dan rata rata skornya di atas 70.

### 8.4 Template pribadi
Saat pengguna mengonfirmasi di jalur Struktur sendiri, struktur disimpan sebagai template pribadi beserta **sidik jari file**: nama sheet, urutan nama kolom, dan tipe kolom. Upload berikutnya dengan sidik jari yang sama langsung memakai template itu.

---

## 9. Daftar Template

Total **24 template dari 11 bidang**. Prioritas: **P1** wajib ada di MVP, **P2** fase 2, **P3** kontribusi komunitas.

| # | Bidang | Template | Kolom wajib | Kolom opsional | Grafik utama | Prioritas |
|---|---|---|---|---|---|---|
| 1 | Penjualan | Penjualan harian | Tanggal, Produk, Total | Kategori, Qty, Harga, Pelanggan | KPI omzet dan transaksi, garis per hari, produk terlaris | P1 |
| 2 | Penjualan | Penjualan per cabang | Tanggal atau Bulan, Cabang, Omzet | Target | Batang per cabang, capaian target | P1 |
| 3 | Penjualan | Penjualan per sales | Tanggal, Sales, Total | Pelanggan, Target | Peringkat sales, progres target | P2 |
| 4 | Penjualan | Penjualan online | Tanggal, Marketplace, Produk, Total | Ongkir, Status pesanan | Donut per marketplace, garis harian | P2 |
| 5 | Stok | Stok gudang | Kode, Barang, Stok | Lokasi, Minimum, Satuan | Tabel stok kritis, batang per lokasi | P1 |
| 6 | Stok | Stok masuk dan keluar | Tanggal, Barang, Masuk, Keluar | Keterangan | Garis mutasi, saldo stok | P2 |
| 7 | Keuangan | Arus kas | Tanggal, Keterangan, Masuk, Keluar | Kategori, Akun | KPI saldo, garis kas, waterfall | P1 |
| 8 | Keuangan | Kas kecil | Tanggal, Keperluan, Nominal | Kategori, PIC | Donut per kategori, total per bulan | P2 |
| 9 | Keuangan | Laba rugi sederhana | Bulan, Akun, Jenis, Nilai | | Waterfall, tren laba | P2 |
| 10 | Keuangan | Piutang dan utang | Nama, Jenis, Nilai, Jatuh tempo | Status | Tabel jatuh tempo, total per status | P2 |
| 11 | SDM | Absensi karyawan | Tanggal, Nama, Status | Jam masuk, Jam pulang, Divisi | Heatmap kehadiran, persentase hadir | P1 |
| 12 | SDM | Cuti karyawan | Nama, Jenis cuti, Mulai, Selesai | Divisi | Sisa cuti, cuti per bulan | P3 |
| 13 | F&B | Penjualan menu | Tanggal, Menu, Jumlah, Total | Jam, Kategori | Menu terlaris, heatmap jam ramai | P1 |
| 14 | F&B | Bahan baku | Tanggal, Bahan, Satuan, Pakai | Sisa, Harga | Pemakaian per bahan, tren biaya | P2 |
| 15 | Pendidikan | Nilai siswa | Kelas, Nama, Mapel, Nilai | Semester | Rata rata per kelas dan mapel | P2 |
| 16 | Pendidikan | Pembayaran SPP | Bulan, Nama, Kelas, Nominal, Status | | KPI tunggakan, status per kelas | P1 |
| 17 | Klinik | Kunjungan pasien | Tanggal, Poli, Jumlah | Dokter | Garis kunjungan, batang per poli | P2 |
| 18 | Klinik | Stok obat | Obat, Stok, Kedaluwarsa | Satuan, Minimum | Tabel hampir kedaluwarsa | P2 |
| 19 | Koperasi | Simpanan anggota | Anggota, Jenis, Tanggal, Nominal | | Total per jenis, pertumbuhan | P2 |
| 20 | Koperasi | Pinjaman anggota | Anggota, Pokok, Sisa, Jatuh tempo | Status | Tabel jatuh tempo, total pinjaman | P3 |
| 21 | Proyek | Progres proyek | Proyek, Tugas, PIC, Target, Progres | Status | Progres per proyek, tugas terlambat | P2 |
| 22 | Marketing | Performa iklan | Tanggal, Kanal, Biaya, Klik, Hasil | | Biaya per hasil, funnel | P2 |
| 23 | Marketing | Leads | Tanggal, Sumber, Nama, Status | Nilai | Funnel status, leads per sumber | P3 |
| 24 | Operasional | Servis kendaraan | Tanggal, Kendaraan, Jenis servis, Biaya | Km, Bengkel | Biaya per kendaraan, jadwal servis | P3 |

Template P1 berjumlah **8**. Masing masing butuh:
- File JSON template
- Contoh file Excel yang realistis (data rekaan, sekitar 500 sampai 2.000 baris)
- Satu file Excel yang "berantakan" (judul bertumpuk, subtotal) untuk tes deteksi

---

## 10. Mesin Dashboard

### 10.1 Spesifikasi widget (disimpan di `widgets.spec_json`)

```ts
type WidgetSpec = {
  jenis:
    | 'kpi' | 'garis' | 'area' | 'batang' | 'batang_mendatar' | 'batang_bertumpuk'
    | 'donut' | 'heatmap' | 'waterfall' | 'funnel' | 'tabel' | 'peringkat' | 'pivot' | 'peta';
  judul: string;
  sumber: { sheetId: string };
  x?: string;                 // id kolom (waktu atau kategori)
  y?: string;                 // id kolom nilai
  kelompok?: string;          // seri tambahan
  hitung: 'jumlah' | 'rata_rata' | 'jumlah_baris' | 'min' | 'maks';
  satuan_waktu?: 'hari' | 'minggu' | 'bulan' | 'tahun';
  filter?: Filter[];
  urut?: 'naik' | 'turun';
  batas?: number;             // contoh: top 10
  bandingkan?: 'periode_lalu' | 'tahun_lalu';
  tampilan?: { warna?: string; label?: boolean; format?: 'rupiah' | 'angka' | 'persen' };
};
```

### 10.2 Cara kerja
1. UI mengirim `WidgetSpec` + filter global ke worker DuckDB lewat `data.queryWidget(spec, filter)`
2. `packages/data` menerjemahkan spec menjadi SQL DuckDB dengan **query builder dan parameter**. Nama kolom selalu diambil dari daftar kolom yang valid, tidak pernah dari teks pengguna mentah
3. Hasil dikembalikan dalam bentuk seri siap pakai untuk ECharts
4. Hasil di cache per (spec, filter, versi data). Cache dibuang saat data berubah

### 10.3 Dashboard otomatis (jalur Struktur sendiri)
Aturan sederhana dari peran kolom:
- Setiap kolom Nilai jadi KPI (maksimal 4)
- Ada kolom Waktu dan Nilai: grafik garis per bulan
- Setiap kolom Kategori: batang per kategori (maksimal 3)
- Ada Kategori dan Nilai: peringkat top 10
- Selalu ada tabel data lengkap di bawah

### 10.4 Filter global
Periode (dengan pilihan "bandingkan dengan periode lalu"), lalu satu filter untuk setiap kolom Kategori yang dipilih pengguna. Filter berlaku ke semua widget di halaman.

### 10.5 Edit data dari web
- Tabel memakai TanStack Table dengan sel yang bisa diedit
- Setiap perubahan disimpan ke tabel `row_edits` di PostgreSQL dan langsung diterapkan di DuckDB browser
- Saat jumlah edit melewati batas (misal 500) atau dashboard dibuka ulang, browser membuat Parquet versi baru yang sudah digabung, mengunggahnya, lalu menghapus edit yang sudah dipadatkan
- Saat file baru dengan template sama di-upload: baris dari Excel diganti, baris `_source = 'web'` dipertahankan, lalu pengguna diberi ringkasan "12 baris dari web tetap disimpan"

### 10.6 Export
- Export Excel: ExcelJS, satu sheet per tabel, format Rupiah dan tanggal Indonesia
- Export gambar grafik: fitur bawaan ECharts (PNG)
- Export PDF dashboard: tampilan cetak (CSS print) lewat dialog cetak browser (fase 2)

### 10.7 Berbagi dashboard
- **Link share hanya baca:** `https://<domain>/s/<token>`
  - Token acak 32 byte. Yang disimpan di database hanya hash SHA 256 dari token
  - Opsi masa berlaku dan tombol "Cabut link"
  - Pembuka link tidak perlu login. Edge Function `share` mencocokkan hash token, lalu mengembalikan spesifikasi dashboard dan signed URL Parquet yang berlaku singkat (misal 10 menit)
  - Grafik dihitung di browser pembuka link, sama seperti pemilik
- **File:** Excel, PDF (dialog cetak browser), snapshot HTML untuk dikirim lewat WhatsApp atau email

## 11. AI (Opsional)

### 11.1 Penyedia yang didukung
| Penyedia | Cara akses | Alamat bawaan | Deteksi dari key |
|---|---|---|---|
| Anthropic | `@ai-sdk/anthropic` | bawaan SDK | diawali `sk-ant-` |
| OpenAI | `@ai-sdk/openai` | bawaan SDK | diawali `sk-proj-`, atau `sk-` (ambigu) |
| Google Gemini | `@ai-sdk/google` | bawaan SDK | diawali `AIza` |
| DeepSeek | `@ai-sdk/openai-compatible` | `https://api.deepseek.com` | diawali `sk-` (ambigu dengan OpenAI) |
| GLM (Z.ai atau BigModel) | `@ai-sdk/openai-compatible` | `https://open.bigmodel.cn/api/paas/v4` (China), Z.ai untuk global | dipilih manual |
| Lainnya (Ollama, OpenRouter, dll) | `@ai-sdk/openai-compatible` | diisi pengguna | dipilih manual |

**Kasus key `sk-` yang ambigu:** saat "Simpan dan tes", server mencoba OpenAI lebih dulu, lalu DeepSeek. Mana yang berhasil, itu yang disimpan.

**Catatan GLM:** key Z.ai (global) dan BigModel (China) tidak bisa saling dipakai, jadi pengguna memilih wilayahnya.

### 11.2 Model
Daftar model per penyedia disimpan di `packages/ai/models.json`, bukan ditulis langsung di kode. Isinya model bawaan (cepat dan murah) dan model kuat. File ini diperbarui lewat rilis aplikasi karena nama model sering berubah.

### 11.3 Fitur AI
| Fitur | Masukan ke AI | Keluaran (divalidasi Zod) |
|---|---|---|
| Usulkan struktur | Nama sheet, nama kolom, 20 baris contoh | Tipe, peran, nama tampil per kolom |
| Petakan ke template | Kolom file + kolom template | Pasangan kolom + alasan |
| Rapikan file berantakan | 50 baris pertama mentah + info sel merge | Baris judul, area tabel, baris yang dibuang |
| Ringkasan laporan | Hasil agregasi widget (bukan data mentah) | 2 sampai 4 kalimat poin penting |
| Tanya data | Pertanyaan + skema kolom | Spesifikasi widget (bukan SQL bebas), lalu dijalankan mesin dashboard |

Prinsip:
- Kirim **sesedikit mungkin data** ke AI: skema dan contoh baris, bukan seluruh file
- AI tidak pernah menulis SQL mentah. AI menghasilkan `WidgetSpec` yang divalidasi
- Ada batas pemakaian per bulan (opsional) dan penghitung token di pengaturan lanjutan

### 11.4 Alur panggilan AI
1. Browser memanggil Edge Function `ai` dengan token login dan data seperlunya (skema, contoh baris, atau hasil agregasi)
2. Fungsi memverifikasi token, mengecek batas pemakaian pengguna
3. Fungsi mengambil `ai_keys` milik pengguna dengan service role, membuka enkripsi di memori
4. Fungsi memanggil penyedia AI, memvalidasi jawaban dengan Zod, lalu mencatat jumlah token ke `ai_usage`
5. Key dan isi data tidak pernah ditulis ke log

Karena panggilan AI lewat server, masalah CORS hilang dan semua penyedia di tabel 11.1 bisa dipakai.

### 11.5 Penyimpanan API key
**Enkripsi berlapis (envelope encryption):**
- **Kunci utama (KEK):** 32 byte acak, disimpan sebagai secret Edge Function (`TAMPAK_KEK_V1`). Tidak pernah ada di database, repo, atau frontend
- **Saat menyimpan:** AES 256 GCM dengan IV acak 12 byte per key. `user_id` dipakai sebagai *additional authenticated data*, jadi ciphertext milik pengguna A tidak bisa dipindah ke baris pengguna B
- **Yang tersimpan di `ai_keys`:** ciphertext, IV, `versi_kunci`, penyedia, 4 karakter terakhir. Tidak ada key asli
- **Rotasi kunci:** tambah `TAMPAK_KEK_V2`, jalankan fungsi admin yang mendekripsi dengan V1 dan mengenkripsi ulang dengan V2, lalu hapus V1
- **Akses:** tabel `ai_keys` tanpa kebijakan RLS untuk pengguna, jadi hanya Edge Function yang bisa membaca
- **Ke browser:** hanya status ("Terhubung"), penyedia, dan 4 karakter terakhir
- **Tes key:** `ai-key` memanggil penyedia dengan permintaan kecil sebelum menyimpan. Key `sk-` yang ambigu dicoba ke OpenAI lalu DeepSeek
- **Hapus key:** baris dihapus permanen

**Pengaman tambahan:**
- Batas panggilan AI per pengguna (misal 60 per jam), dicatat di `ai_usage`
- Batas pemakaian bulanan opsional yang diatur pengguna
- Saran di layar Pengaturan AI: buat key khusus untuk Tampak dan pasang batas pemakaian di situs penyedia

Alternatif yang dipertimbangkan: Supabase Vault. Tidak dipilih untuk MVP karena enkripsi di Edge Function lebih mudah dirotasi, dites, dan dipindahkan ke hosting lain.

## 12. API

### 12.1 Lewat PostgREST (supabase-js, dibatasi RLS)
CRUD langsung untuk `imports`, `sheets`, `columns`, `relations`, `dashboards`, `pages`, `widgets`, `row_edits`, `templates`, `synonyms`, `shares`. Tidak perlu menulis endpoint sendiri.

### 12.2 Edge Functions
| Fungsi | Metode | Fungsi |
|---|---|---|
| `ai-key` | GET | Status key: terhubung atau tidak, penyedia, 4 karakter terakhir |
| `ai-key` | POST | Tes lalu simpan key (terenkripsi) |
| `ai-key` | DELETE | Hapus key |
| `ai` | POST `/:fitur` | `suggest-structure`, `map-template`, `clean-sheet`, `summarize`, `ask` |
| `share` | GET `/:token` | Spesifikasi dashboard + signed URL Parquet (tanpa login) |

### 12.3 Modul di browser (Web Worker)
| Modul | Fungsi utama |
|---|---|
| `excel` | `readWorkbook`, `detectSheets`, `exportSheet` |
| `core` | `detectTypes`, `detectRoles`, `matchTemplate`, `autoDashboard`, `fingerprint` |
| `data` | `toParquet`, `loadSheet` (unduh + cache), `queryWidget`, `applyEdits`, `compact` |

## 13. Desain dan Handoff

### 13.1 Sumber desain
Canvas desain "Tampak, Excel jadi dashboard" berisi 13 layar. Folder `design/` di repo berisi:
- `design/screens/*.html`: sumber setiap layar (HTML dengan style inline). Jadikan acuan ukuran, warna, jarak, dan teks
- `design/tokens.json`: token warna, huruf, jarak, sudut, dan bayangan
- `design/tailwind.tokens.ts`: token yang sama dalam bentuk tema Tailwind
- `design/DESIGN.md`: daftar layar, rute, komponen, dan aturan teks

### 13.2 Komponen yang perlu dibuat di `packages/ui`
Button (utama, sekunder, amber, bahaya), Badge/Chip, Card, Stepper (Upload, Cek data, Dashboard), SegmentedTabs, Select, Input, Checkbox, Toggle, Table, EmptyState, Dropzone, KpiCard, ChartCard (judul, sumber, tombol ubah), FilterBar, PageTabs, SettingsLayout (menu samping), RoleBadge (ikon peran kolom), StatusPill, Toast, Dialog.

### 13.3 Catatan desain
- Warna dan huruf saat ini memakai design system Lentera Bisnis. Boleh dipakai apa adanya atau diganti identitas Tampak sendiri nanti
- Setiap layar sudah responsif (menu menumpuk di layar sempit). Prioritas lebar 1280 sampai 1440 px
- Teks yang perlu disesuaikan: landing page ("Unduh untuk Windows" jadi "Mulai gratis"), layar Mulai ("tersimpan di komputermu" jadi "tersimpan aman di akunmu"), Pengaturan AI (penjelasan enkripsi di server)
- Layar yang belum didesain: **Masuk**, **Dashboard yang dibagikan**, dialog **Bagikan dashboard**, menu akun (nama, keluar, hapus akun)

---

## 14. Deploy Gratis

| Bagian | Layanan | Catatan |
|---|---|---|
| Frontend dan landing | Cloudflare Pages (gratis) | File statis, header COOP/COEP dan CSP lewat `_headers` |
| Auth, database, storage, fungsi | Supabase (paket gratis) | Satu proyek untuk produksi, satu untuk staging (paket gratis memberi 2 proyek aktif) |
| Email link masuk | Resend (paket gratis) lewat SMTP di Supabase Auth | |
| Login Google | Google Cloud Console (gratis) | Buat OAuth client, masukkan ke Supabase Auth |
| Backup admin | GitHub Actions + Cloudflare R2 (gratis) | `pg_dump` dan salinan bucket mingguan |

### 14.1 Alur deploy
1. Push ke `main`
2. GitHub Actions: tes, uji RLS, build frontend
3. `supabase db push` untuk migrasi, `supabase functions deploy` untuk fungsi
4. Cloudflare Pages menerbitkan frontend
5. Pull request mendapat pratinjau frontend yang terhubung ke proyek Supabase staging

### 14.2 Secret yang dibutuhkan
| Secret | Disimpan di | Dipakai oleh |
|---|---|---|
| `TAMPAK_KEK_V1` | Supabase Edge Function secrets | Enkripsi API key |
| `SUPABASE_SERVICE_ROLE_KEY` | Otomatis tersedia di Edge Function | Akses `ai_keys` dan pembuatan signed URL |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Variabel build Cloudflare Pages | Frontend (aman untuk publik, dilindungi RLS) |
| Google OAuth client id dan secret | Dashboard Supabase Auth | Login Google |
| SMTP Resend | Dashboard Supabase Auth | Email link masuk |
| `SUPABASE_ACCESS_TOKEN`, `CLOUDFLARE_API_TOKEN` | GitHub Actions secrets | Deploy |

Service role key **tidak pernah** dipakai di frontend.

### 14.3 Saat pengguna bertambah
Paket gratis cocok untuk peluncuran dan puluhan pengguna aktif. Tanda perlu naik ke paket berbayar Supabase: storage mendekati 1 GB, atau tidak ingin risiko proyek dijeda. Biaya ini satu satunya biaya rutin yang muncul.

### 14.4 Pasang sendiri (untuk komunitas open source)
Developer bisa memasang instance sendiri: buat proyek Supabase, jalankan `supabase db push` dan `supabase functions deploy`, isi secret, lalu deploy frontend ke hosting statis mana pun. Panduan lengkap di `docs/self-host.md`. Pengguna awam cukup memakai instance resmi.

## 15. Keputusan Terbuka (selesaikan sebelum coding)

- [x] **Bentuk aplikasi:** web app, frontend di Cloudflare Pages
- [x] **Backend:** Supabase (Auth, PostgreSQL + RLS, Storage, Edge Functions)
- [x] **Data:** disimpan di Supabase Storage sebagai Parquet, dihitung di browser
- [x] **Login:** Google + link email, tanpa kata sandi
- [x] **API key:** disimpan di server dengan enkripsi berlapis, AI dipanggil lewat Edge Function
- [ ] **Lisensi:** AGPL 3.0 atau MIT? (Karena sekarang ada layanan online, AGPL mewajibkan siapa pun yang menjalankan versi modifikasi sebagai layanan untuk membuka kodenya)
- [ ] **Nama final:** Tampak. Cek ketersediaan nama di GitHub, npm, dan domain
- [ ] **Kuota per pengguna:** 30 MB cukup? Simpan file Excel asli secara bawaan atau tidak?
- [ ] **Batas AI per pengguna:** 60 panggilan per jam cukup?
- [ ] **Domain:** pakai `*.pages.dev` gratis, atau beli domain sendiri (dibutuhkan juga untuk tampilan layar login Google yang meyakinkan)
- [ ] **Batas file MVP:** 20 MB dan 300 ribu baris cukup?
- [ ] **Template P1:** setuju dengan 8 template di bagian 9?
- [ ] **Bahasa Inggris:** perlu sejak MVP?
- [ ] **Identitas visual:** tetap pakai tampilan Lentera Bisnis, atau buat design system Tampak?

## 16. Tahapan Kerja

Perkiraan untuk satu developer full stack. Angka kasar, akan direvisi setelah fase 0.

### Fase 0: Fondasi (1 sampai 2 minggu)
- Monorepo, lint, format, CI
- Deploy otomatis ke Cloudflare Pages
- Proyek Supabase produksi dan staging, migrasi awal, RLS, uji pgTAP
- Login Google dan link email
- DuckDB WASM di Web Worker: Excel ke Parquet, unggah ke Storage, unduh dan query
- Edge Function `ai-key` dengan enkripsi, uji Vercel AI SDK di Deno untuk setiap penyedia
- Token desain dan komponen dasar di `packages/ui`
- **Selesai jika:** pengguna bisa login, upload satu file Excel, menutup browser, login dari browser lain, dan datanya masih ada. Pengguna kedua tidak bisa melihat data pengguna pertama

### Fase 1: MVP (6 sampai 8 minggu)
- Upload, baca Excel, deteksi area, baris judul, tipe, dan peran
- Layar Mulai pertama kali dan Upload
- Cek data jalur Template (pencocokan + sinonim) dan jalur Struktur sendiri
- 8 template P1 beserta contoh file
- Mesin dashboard: KPI, garis, area, batang, donut, tabel, peringkat
- Filter periode, edit dan tambah baris, export Excel
- Layar Masuk, Pengaturan AI (simpan, tes, hapus key) dan fitur "Usulkan struktur"
- Kuota penyimpanan per pengguna
- Cadangan data (unduh dan pulihkan .zip)
- PWA: bisa dipasang dan dibuka offline
- **Selesai jika:** 10 file Excel nyata dari calon pengguna bisa jadi dashboard tanpa bantuan

### Fase 2 (1 sampai 2 bulan)
- Layar Rapikan tabel lengkap, template pribadi dengan sidik jari
- Editor grafik (ganti jenis, kolom, cara hitung, tampilan), tata letak seret dan ubah ukuran
- Filter global per kategori, drill down
- Fitur AI lain: ringkasan, tanya data, petakan ke template, rapikan file
- Template P2, sinkron galeri komunitas
- Link share hanya baca, export PDF dan snapshot HTML

### Fase 3
- Relasi antar sheet dan grafik gabungan (layar Model data dan Dashboard banyak sheet)
- Grafik lanjutan: heatmap, waterfall, funnel, pivot, peta
- Template P3 dan kontribusi komunitas
- Bahasa Inggris

---

## 17. Pengujian

| Jenis | Alat | Fokus |
|---|---|---|
| Unit | Vitest | Deteksi tipe, peran, baris judul, pencocokan kolom, query builder |
| Kumpulan file uji | Vitest | Folder `fixtures/` berisi file Excel nyata dan berantakan. Setiap kasus gagal baru jadi file uji |
| Integrasi | Vitest + Supabase lokal (`supabase start`) | Upload, simpan, muat ulang, edit, share |
| Keamanan data | pgTAP | Setiap kebijakan RLS dan Storage: pengguna lain tidak bisa baca atau ubah |
| Keamanan key | Vitest pada `_shared/crypto.ts` | Enkripsi dan dekripsi, AAD salah ditolak, rotasi kunci |
| End to end | Playwright (Chrome, Edge, Firefox, Safari) | Alur Mulai, Upload, Cek data, Dashboard |
| Performa | Playwright | File 50 ribu dan 300 ribu baris: waktu baca, waktu query, pemakaian memori |

Target performa:
- File 50 ribu baris: upload sampai halaman Cek data di bawah 5 detik
- Query widget di bawah 300 ms

---

## 18. Keamanan dan Privasi

### 18.1 Login dan sesi
- Supabase Auth, tanpa kata sandi (Google dan link email)
- Batas percobaan kirim link email dari Supabase Auth, ditambah CAPTCHA (Cloudflare Turnstile, gratis) di form email
- Sesi memakai token akses berumur pendek dan refresh token dari Supabase

### 18.2 Data
- RLS aktif di setiap tabel, diuji otomatis di CI
- Bucket Storage privat. Akses lewat kebijakan per folder `user_id` atau signed URL berumur pendek
- Data di server terenkripsi saat disimpan (fitur bawaan Supabase) dan saat dikirim (HTTPS)
- File upload diperlakukan sebagai data. Makro dan rumus tidak dijalankan
- Query DuckDB selalu lewat query builder dengan daftar kolom yang valid
- Hapus akun: menghapus semua baris, file Storage, dan API key milik pengguna

### 18.3 API key
Lihat bagian 11.5. Ringkasnya: AES 256 GCM dengan kunci utama di secret server, tidak pernah kembali ke browser, bisa dirotasi, tidak tercatat di log.

### 18.4 Frontend
- Content Security Policy ketat lewat `_headers`: hanya boleh terhubung ke domain Supabase proyek ini
- Tanpa script dan font dari pihak ketiga
- Service role key tidak pernah ada di frontend

### 18.5 Lain lain
- Edge Function tidak mencatat isi permintaan AI, hanya jumlah token
- Tidak ada telemetri pihak ketiga
- `SECURITY.md` berisi cara melaporkan celah keamanan
- Kebijakan privasi sederhana di landing page: data apa yang disimpan, di mana, dan cara menghapusnya

## 19. Dokumen Open Source yang Disiapkan

- `README.md`: apa itu Tampak, tangkapan layar, tombol "Buka Tampak", cara pakai 2 langkah
- `docs/panduan-pengguna.md`: bergambar, untuk orang awam
- `docs/membuat-template.md`: cara membuat template JSON tanpa coding
- `CONTRIBUTING.md`: cara menjalankan proyek di laptop
- `CODE_OF_CONDUCT.md`, `SECURITY.md`, `LICENSE`
- Template issue GitHub: "File saya gagal terbaca" (dengan pilihan melampirkan file contoh yang sudah disamarkan), "Usulan template", "Laporan bug"

---

## 20. Menjalankan di Laptop (developer)

Kebutuhan: Node.js LTS, pnpm, Git, Docker Desktop (hanya untuk menjalankan Supabase lokal), Supabase CLI.

```bash
pnpm install
supabase start                 # Supabase lokal (Postgres, Auth, Storage, Functions)
supabase db reset              # jalankan migrasi + seed template resmi
supabase functions serve       # Edge Functions lokal
pnpm dev                       # aplikasi di http://localhost:5173
pnpm test                      # unit + integrasi
supabase test db               # uji RLS
```

File `.env.local` berisi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` dari output `supabase start`. Secret fungsi lokal di `supabase/functions/.env` (berisi `TAMPAK_KEK_V1` untuk pengembangan, jangan dipakai di produksi).
