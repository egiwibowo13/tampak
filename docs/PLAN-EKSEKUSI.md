# Plan Eksekusi Tampak

Turunan dari `RENCANA-IMPLEMENTASI.md` (RI) dan `design/`. RI menjelaskan **apa** yang dibangun. Dokumen ini menjelaskan **urutan, pemilik, dan kontrak** pengerjaannya, plus koreksi atas RI dan desain. Jika keduanya berbeda, dokumen ini yang berlaku.

Fakta teknis di bagian 2 dicek pada 12 Desember 2026.

---

## 1. Keputusan

**Aturan:** gelombang tidak boleh dimulai selama masih ada pertanyaan terbuka yang batas waktunya gelombang itu. Pertanyaan baru dicatat di 1.2, ditanyakan ke pengguna, lalu dipindah ke 1.1.

### 1.1 Sudah diputuskan (12 Desember 2026)

| # | Hal | Keputusan |
|---|---|---|
| K1 | Database uji | Docker lokal lewat integrasi WSL |
| K2 | Cakupan MVP | Disesuaikan seperti bagian 4 |
| K3 | Key `sk-` | Pengguna memilih OpenAI atau DeepSeek. Tidak pernah dicoba ke keduanya |
| K4 | Lisensi | AGPL 3.0 |
| K5 | Nama | Tampak |
| K6 | Penyimpanan | Kuota **15 MB** per pengguna. File Excel asli tidak disimpan |
| K7 | Batas file | **10 MB** dan **100 ribu baris** |
| K8 | Template P1 | 8 template: Penjualan harian, Penjualan per cabang, Stok gudang, Stok masuk dan keluar, Arus kas, Absensi karyawan, Penjualan menu, Pembayaran SPP. RI bagian 9 hanya menandai 7, Stok masuk dan keluar ditambahkan. Absensi, Arus kas, dan Penjualan menu memakai batang dulu |
| K9 | Batas AI | 60 panggilan per jam, ditambah batas bulanan opsional dalam **jumlah panggilan** |
| K10 | Domain | Mulai dari `*.pages.dev` |
| K11 | Bahasa Inggris | Tidak di MVP, tanpa pustaka i18n |
| K12 | Identitas visual | Lentera Bisnis |
| K13 | Demo | `/demo`: contoh data diolah di browser, tanpa login dan tanpa server |
| K14 | Layar tanpa desain | Masuk, Dashboard saya, dan menu akun dirancang `tampak-ui` memakai token dan pola yang ada. Pengguna meninjau tangkapan layarnya |
| K15 | Hapus akun | Langsung dan permanen, setelah dialog konfirmasi dan tawaran unduh cadangan |
| K16 | Kontak | GitHub Issues untuk masalah umum, email khusus proyek untuk data pribadi. Ditulis `[EMAIL]` sampai alamatnya ada |
| K17 | File uji 4.1 | Pengguna tidak punya file Excel nyata, jadi 10 file dibuat sendiri. Dibuat agent terpisah yang **tidak membaca** kode deteksi, template, dan fixture yang ada, dengan meniru kebiasaan file usaha asli. Keputusan ini mengganti syarat "file nyata" di skill `team`. Batasnya: hasil ini belum membuktikan file milik orang lain pasti terbaca, dan itu ditulis di `docs/STATUS.md` |
| K18 | Hapus dashboard | Satu upload = satu dashboard, dengan satu halaman per sheet. Menghapus dashboard menghapus datanya juga (baris, edit, dan file Storage), permanen, setelah dialog konfirmasi |
| K19 | Penyedia "Lainnya" | Hanya OpenRouter. `AI_HOST_DIIZINKAN` bawaan: host kelima penyedia utama ditambah `openrouter.ai` |
| K20 | Email commit | `32433634+egiwibowo13@users.noreply.github.com`. Riwayat yang memakai alamat lain diganti sebelum push pertama |
| K21 | Cara masuk | Email dan kata sandi, langsung masuk setelah daftar tanpa konfirmasi email. Tanpa login Google dan link email. Ini mengganti RI 1.2, 3, 14, dan 18.1. Pemulihan kata sandi belum ada, jadi jangan tampilkan tautan "Lupa kata sandi", dan beri tahu pengguna saat mendaftar |
| K22 | Anti bot | Turnstile dipasang di 4.4, bukan di 1.4a. Sampai saat itu hanya pembatasan bawaan Supabase |
| K23 | Model | Semua agent memakai `sonnet`, termasuk reviewer, dan `haiku` untuk pekerjaan mekanis yang dijaga tes. `opus` tidak dipakai. Ini mengganti tabel di skill `team` dan `model` di `.claude/agents` |
| K24 | Bahasa kode | Semua kode berbahasa Inggris, termasuk istilah domain dan kolom database. Nama berbahasa Indonesia di RI, skill, dan bagian lain plan ini dibaca lewat daftar istilah di bagian 3 |
| K25 | Kata sandi | Minimal 8 karakter, tanpa aturan campuran huruf dan angka |
| K26 | Tes API key | Dihitung ke batas 60 panggilan per jam dan batas bulanan |
| K27 | Periode KPI | Tanpa filter periode, KPI yang punya perbandingan menampilkan bulan terakhir di data, dibandingkan bulan sebelumnya (atau bulan sama tahun lalu). Nama bulannya ditulis di kartu |
| K28 | Data pada OpenRouter | Panggilan OpenRouter selalu memakai `data_collection: "deny"`, termasuk tes key (menjawab T5) |
| K29 | Data untuk "Usulkan struktur" | Hanya nama kolom dan 20 baris contoh. Nama sheet tidak dikirim, walaupun RI 11.3 menyebutnya |
| K30 | Upload ulang | Dimulai dari tombol ganti data di dashboard. Nama sheet harus sama, kalau tidak ditolak |
| K31 | Kolom saat upload ulang | Kolom baru di file diabaikan dan disebut di ringkasan |
| K32 | Pulihkan cadangan | Selalu menambah, tidak menimpa. Memulihkan dua kali menghasilkan dashboard dobel |

Angka K6 dan K7 menggantikan RI 2.4, 7.4, 16, dan 17.

### 1.2 Masih terbuka

| # | Pertanyaan | Batas waktu |
|---|---|---|
| T1 | Alamat email proyek untuk `[EMAIL]` | Sebelum tahap 4D |
| T2 | Nama Tampak tersedia di GitHub? Akun atau organisasi apa untuk `[USERNAME]`? | Sebelum tahap 4D |
| T3 | Domain sendiri atau tetap `*.pages.dev` saat rilis? | Sebelum tahap 4D |
| T6 | Pemulihan kata sandi (K21): pasang layanan email sebelum rilis? Pengirim email umumnya butuh domain sendiri, jadi dijawab bersama T3 | Sebelum tahap 4D |


### 1.3 Yang disiapkan pengguna

| Hal | Dibutuhkan untuk |
|---|---|
| Docker Desktop aktif di WSL | 0.4, dan semua tugas backend |
| API key AI untuk uji coba | Bukti akhir 1.2 |
| Akun Cloudflare | Bukti akhir 1.1 |
| Akun Supabase | 4.4. Resend hanya jika T6 dijawab ya |

---

## 2. Koreksi atas RI dan desain

### 2.1 Penghalang teknis

| # | Temuan | Dampak | Solusi |
|---|---|---|---|
| 1 | `duckdb-eh.wasm` berukuran 34 MiB. Batas Cloudflare Pages 25 MiB per file | Deploy gagal | Simpan sebagai `.wasm.gz` (7,7 MiB), buka dengan `DecompressionStream`, berikan ke DuckDB sebagai blob URL. Cadangan: Cloudflare R2 |
| 2 | Ekstensi `parquet` tidak ada di dalam DuckDB WASM. Diunduh dari `extensions.duckdb.org` saat dipakai (sudah dites) | Diblokir CSP (RI 18.4), gagal saat offline | Simpan sendiri (3,1 MiB) dan arahkan `custom_extension_repository` ke domain sendiri. Kunci versi DuckDB secara persis |
| 3 | Key `anon` dan `service_role` Supabase dihentikan awal 2027 | RI 14.2 memakai key lama | Pakai `sb_publishable_` di frontend dan `SUPABASE_SECRET_KEYS` di Edge Function |
| 4 | `tailwind.tokens.ts` mengganti skala jarak (5 = 24 px, 9 = 96 px) | Komponen shadcn rusak: `h-9` jadi 96 px, bukan 36 px | Jangan pasang blok `spacing`. Pakai skala bawaan Tailwind, petakan token: `space-5` = `p-6` |
| 5 | Paket `xlsx` di npm berhenti di 0.18.5 | Versi lama | Instal tarball 0.20.3 dari `cdn.sheetjs.com` sesuai dokumentasi SheetJS |
| 6 | CSP melarang script pihak ketiga (RI 18.4), tapi Turnstile (RI 18.1) butuh `challenges.cloudflare.com` | CAPTCHA tidak jalan | Beri pengecualian `script-src` dan `frame-src` untuk domain itu. DuckDB juga butuh `wasm-unsafe-eval` dan `blob:` |

### 2.2 Celah di rancangan

| # | Temuan | Solusi |
|---|---|---|
| 1 | Aturan RLS "pengguna boleh update miliknya" berlaku juga untuk `profiles.kuota_mb`. **Pengguna bisa menaikkan kuotanya sendiri** | Grant `update` hanya untuk kolom `nama` |
| 2 | `ai_usage` bisa dihapus pengguna, jadi **batas panggilan AI bisa direset** | Pengguna hanya boleh `select`. Penulisan lewat Edge Function |
| 3 | Kuota dicek di browser dari `ukuran_bytes` yang juga ditulis browser | Kebijakan Storage menghitung ukuran asli dari `storage.objects`, ditambah `file_size_limit` di bucket |
| 4 | `base_url` bebas dipanggil dari server. **Risiko SSRF** | Daftar host yang diizinkan lewat variabel lingkungan, hanya HTTPS, tanpa mengikuti redirect |
| 5 | Ollama lokal tidak bisa dijangkau Edge Function, padahal RI 11.1 dan layar 10 menjanjikannya | Hapus dari teks. Hanya untuk instance yang dipasang sendiri |
| 6 | "Hapus akun" (RI 18.2) tidak punya fungsi server | Tambah Edge Function `akun` (DELETE) |
| 7 | Tabel anak tidak konsisten soal `user_id` (RI 6.1 dan 6.2) | Semua tabel punya `user_id`, dengan foreign key gabungan `(induk_id, user_id)`. RLS jadi seragam |
| 8 | `WidgetSpec` hanya bisa menghitung satu kolom. **5 dari 8 template P1 tidak bisa dibuat utuh:** rata rata belanja, capaian target, stok di bawah minimum, saldo kas, persentase hadir | Pakai tipe `Ukuran` di bagian 3 |
| 9 | Template P1 memakai heatmap dan waterfall, padahal keduanya baru ada di fase 3 | Versi 1: Arus kas memakai batang masuk dan keluar. Absensi dan Penjualan menu memakai batang |
| 10 | Contoh template di RI 8.1 memakai kolom opsional `qty` untuk grafik | Widget dilewati jika kolomnya tidak terpetakan, atau memakai `cadangan` |
| 11 | Skor pencocokan bisa mencapai 120. "Nilai" ke Total mendapat 90 (cocok otomatis), padahal layar 03 menunjukkan "Perlu dicek" | Batasi 100. Sinonim ambigu seperti "nilai" dan "jumlah" diberi bobot 40, bukan 60, sehingga skornya 70 |
| 12 | Kamus sinonim berlaku untuk semua template: "jumlah" selalu Qty, padahal di Kas kecil artinya Nominal | Sinonim bisa ditimpa per template |
| 13 | "Kategori" dipakai sebagai tipe dan peran | Kategori hanya peran. Tipe: teks, angka, rupiah, persen, tanggal |
| 14 | Template Penjualan per cabang butuh "Tanggal atau Bulan" | Deteksi tanggal menerima "Nov 2026" dan "November 2026" sebagai tanggal 1 bulan itu |
| 15 | `row_key` tidak didefinisikan. Dua tab yang memadatkan bersamaan bisa saling menimpa | Kolom `_row_id` dan `_source` ditulis ke Parquet. Pemadatan lewat RPC yang mengecek `versi_data` |
| 16 | Path Storage berbeda di RI 2.3 dan 6.3 | Pakai `{user_id}/{sheet_id}/v{versi}.parquet` di bucket `data` |
| 17 | Refresh di layar Cek data menghilangkan file | Simpan file di OPFS `staging/{importId}` sampai dikonfirmasi |
| 18 | `packages/ai/models.json` tidak ada di struktur repo | Pindah ke `supabase/functions/_shared/models.json` |
| 19 | Layar 10, 11, 12 menautkan "Dashboard saya", tapi tidak ada layar maupun rutenya | Rute `/`, masuk MVP |
| 20 | RI 6.1 menyimpan template dan sinonim resmi di database, padahal `/demo` berjalan tanpa server (K13) | Yang resmi ikut di bundle dari `packages/templates`. Tabel `templates` dan `synonyms` hanya berisi milik pengguna, jadi `user_id` wajib dan RLS-nya seragam |
| 21 | Tabel `relations` dan `shares` baru dipakai di fase 2 dan 3 | Tidak dibuat di MVP, supaya tidak ada tabel tanpa pemakai yang harus dijaga |
| 22 | Google bisa memakai data dari paket gratis Gemini untuk memperbaiki produknya | Disebut di layar 10 (3.3b) dan kebijakan privasi (3.7a) |

### 2.3 Teks desain yang sudah tidak benar

Desain dibuat saat Tampak masih aplikasi desktop. Sekarang data disimpan di server, jadi **klaim privasi berikut salah dan wajib diganti**, di luar daftar RI 13.3:

| Layar | Teks lama | Pengganti |
|---|---|---|
| 00 | "datamu tetap di komputermu" | "datamu tersimpan aman di akunmu" |
| 00 | "Tanpa akun", "Unduh untuk Windows, Mac, Linux", panduan Docker | "Daftar dengan email", "Mulai gratis", panduan pasang sendiri |
| 01 | "Semua data tersimpan di komputermu sendiri." | "Datamu tersimpan aman di akunmu." |
| 04 | "data tidak dikirim ke kami" | "Hanya nama kolom dan 20 baris contoh yang dikirim ke penyedia AI." |
| 10 | "terenkripsi di servermu sendiri" | "API key disimpan terenkripsi dan tidak pernah ditampilkan lagi." |
| 12 | "Tampak tidak mengirim data laporanmu ke mana pun." | "Datamu hanya bisa dibuka lewat akunmu. Fitur AI mengirim sebagian data ke penyedia yang kamu pilih." |

---

## 3. Kontrak bersama

Ada di `packages/core/src/contracts/` (Zod). Hanya lead yang mengubahnya. File itu sumber kebenaran, bagian ini hanya ringkasannya.

```ts
type ColumnType = 'text' | 'number' | 'rupiah' | 'percent' | 'date';
type ColumnRole = 'time' | 'category' | 'value' | 'key' | 'ignore';

type Filter =
  | { column: string; op: 'in'; values: string[]; loose?: boolean }
  | { column: string; op: 'between'; from: string | number; to: string | number }
  | { column: string; op: 'lt' | 'lte' | 'gt' | 'gte'; value: number | string }
  | { column: string; op: 'lt' | 'lte' | 'gt' | 'gte'; other_column: string }; // stok <= minimum

type BaseMeasure =
  | { agg: 'sum' | 'avg' | 'min' | 'max' | 'count_distinct'; column: string; filters?: Filter[] }
  | { agg: 'count'; filters?: Filter[] };

type Measure = BaseMeasure | { agg: 'ratio' | 'difference'; a: BaseMeasure; b: BaseMeasure }; // satu tingkat saja

type WidgetSpec = {
  version: 1;
  kind: 'kpi' | 'line' | 'area' | 'bar' | 'bar_horizontal' | 'donut' | 'ranking' | 'table';
  title: string;
  sheet_id: string;
  x?: string;
  measures: Measure[]; // lebih dari satu = beberapa seri. Kosong untuk table
  group_by?: string;
  time_unit?: 'day' | 'week' | 'month' | 'year';
  filters?: Filter[];
  sort?: 'asc' | 'desc';
  limit?: number;
  compare?: 'previous_period' | 'previous_year';
  format?: 'rupiah' | 'number' | 'percent';
};
```

- Template memakai bentuk yang sama, tapi kolomnya berupa `key` template. `bindTemplate(template, mapping, sheetId)` di `core` mengubahnya menjadi id kolom dan membuang widget yang kolomnya tidak ada, atau memakai `fallback`
- Kolom status di template punya `known_values`, misalnya `{ "present": ["hadir", "h", "masuk"] }`. Tanpa ini persentase hadir dan tunggakan SPP meleset
- `ratio` dengan pembagi 0 menghasilkan `null` dan ditampilkan sebagai "Belum ada data"

Antarmuka antar paket (`interfaces.ts`): `readWorkbook` di excel; `detectSheet`, `matchTemplates`, `bindTemplate`, `autoDashboard`, `convertValue` di core; `toParquet`, `loadSheet`, `queryWidget`, `queryTable` di data.

**Daftar istilah** untuk membaca RI, skill, dan bagian lain plan:

| Indonesia | Kode |
|---|---|
| tipe, peran, ukuran, hitung | `type`, `role`, `measure`, `agg` |
| kolom, baris, sel, judul, satuan waktu | `column`, `row`, `cell`, `title` (baris judul: `header_row`), `time_unit` |
| sidik jari, sinonim, pemetaan, cadangan widget, nilai dikenal | `fingerprint`, `synonyms`, `mapping`, `fallback`, `known_values` |
| bidang, wajib, kunci template | `industry`, `required`, `key` |
| nama, kuota_mb, dibuat_pada, diubah_pada | `name`, `quota_mb`, `created_at`, `updated_at` |
| versi_data, ukuran_bytes, jumlah_baris, area_tabel | `data_version`, `size_bytes`, `row_count`, `table_area` |
| penyedia, versi_kunci, empat_terakhir, fitur, token_masuk, token_keluar | `provider`, `key_version`, `last_four`, `feature`, `input_tokens`, `output_tokens` |
| `padatkan_sheet`, fungsi `akun` | `compact_sheet`, fungsi `account` |
| `GalatTampak`, `{ kode, pesan }`, `BATAS` | `AppError`, `{ code, message }`, `LIMITS` |
| `<nama>.harapan.json` | `<name>.expected.json` |

---

## 4. Cakupan MVP yang disesuaikan

Beberapa tombol di layar MVP menuju fitur fase 2 atau 3.

**Masuk ke MVP:**
- Rapikan tabel versi minimal: pilih baris judul dan area. Tanpa ini pengguna buntu saat deteksi salah
- Template pribadi dengan sidik jari, karena pilihannya ada di layar 03 dan 04
- Dashboard saya, menu akun, dan hapus akun

**Disembunyikan sampai fasenya tiba** (jangan tampilkan tombol mati):

| Layar | Elemen | Fase |
|---|---|---|
| 03 | Petakan dengan AI | 2 |
| 04 | Hubungan antar sheet | 3 |
| 04 | Tambah kolom hitungan (tidak ada di RI) | 2 |
| 06 | Bagikan link, Ringkasan AI, Tanya data | 2 |

KPI "Stok menipis" di layar 06 mengambil data dari sheet lain, jadi di MVP hanya muncul di dashboard sheet Stok.

---

## 5. Tim agent

| Agent | Wilayah file | Skill utama |
|---|---|---|
| **Lead** (sesi utama, lewat `/team`) | root, `packages/core/src/contracts`, `.github`, `docs`, penggabungan dan commit | `cek-selesai` |
| `tampak-backend` | `supabase/`, `packages/api` | `migrasi-rls`, `edge-function` |
| `tampak-engine` | `packages/core` (selain contracts), `packages/excel`, `packages/templates`, `fixtures/` | `deteksi-excel`, `template-dashboard` |
| `tampak-data` | `packages/data` | `duckdb-wasm` |
| `tampak-ui` | `packages/ui`, `apps/web`, `apps/landing`, `e2e/` | `layar-ke-react`, `teks-ui` |
| `tampak-reviewer` | hanya baca | semua |

Definisinya ada di `.claude/agents/`, skill di `.claude/skills/`.

**Aturan main:**
1. Satu file hanya punya satu pemilik. Butuh perubahan di wilayah lain? Kirim pesan ke pemiliknya
2. Hanya lead yang menambah dependensi, mengubah kontrak, commit, dan menjalankan `graphify update .`
3. Urutan serial dan paralel mengikuti tabel tahap di bagian 6, maksimal 4 agent bersamaan. Token terpakai berlipat sesuai jumlah agent
4. Tugas selesai jika `cek-selesai` lulus, bukan saat kode selesai ditulis
5. Akhir setiap gelombang: `tampak-reviewer` memeriksa, temuan diperbaiki, baru lanjut

**Kapan memakai apa:**
- **Agent team:** tahap paralel di bagian 6. Masih eksperimental, diaktifkan lewat `.claude/settings.json`. Teammate tidak kembali setelah `/resume`, jadi usahakan satu gelombang selesai dalam satu sesi atau catat statusnya di bagian 6
- **Subagent biasa:** satu tugas terpisah, misalnya satu template atau satu review
- **Sesi utama saja:** gelombang 0 dan perbaikan kecil
- **Tahap serial:** satu agent saja, sisanya dimatikan

---

## 6. Gelombang kerja

**Cara baca:**
- Gelombang selalu **serial**. Gelombang N+1 mulai setelah gerbang gelombang N lulus
- Tahap dalam satu gelombang (1A, 1B, dan seterusnya) juga **serial**
- Jalur dalam satu tahap **paralel**. Satu jalur = satu teammate. Tanda `→` di dalam jalur berarti berurutan
- Paling banyak 4 jalur per tahap. Dua jalur tidak pernah menulis file yang sama

Ubah `[ ]` menjadi `[x]` setelah lulus `cek-selesai`.

### Ringkasan

| Gelombang | Mode | Jalur terbanyak |
|---|---|---|
| 0 Kerangka | Serial penuh | 1 (lead) |
| 1 Fondasi | 1A paralel → 1B serial → 1C paralel → 1D serial | 4 |
| 2 Upload sampai dashboard | 2A sampai 2D paralel → 2E serial | 4 |
| 3 Melengkapi MVP | 3A dan 3B paralel → 3C dan 3D serial | 4 |
| 4 Rilis | 4A paralel → 4B sampai 4D serial | 2 |

### Gelombang 0: Kerangka
**Serial penuh, dikerjakan lead.** Semua tugas menulis file root yang sama, jadi tidak bisa diparalelkan.

`0.1 → 0.2 → 0.3 → 0.4 → 0.5`

- [x] 0.1 `git init`, `.gitignore`, LICENSE AGPL 3.0, pnpm workspaces, TypeScript strict, Biome, Vitest, dan dependensi utama semua paket
- [x] 0.2 Script root: `dev`, `build`, `lint`, `typecheck`, `test`, `e2e`
- [x] 0.3 Kontrak Zod dari bagian 3, termasuk `HasilDeteksi`, `HasilCocok`, dan `HasilWidget`, beserta tesnya
- [x] 0.4 Supabase CLI sebagai devDependency, `supabase init`, `supabase start` jalan
- [x] 0.5 GitHub Actions: lint, typecheck, test, build

**Gerbang 0:** `pnpm lint && pnpm typecheck && pnpm test && pnpm build` lulus, dan `supabase start` jalan. Kontrak di 0.3 harus lengkap, karena semua jalur paralel sesudahnya bergantung padanya.

### Gelombang 1: Fondasi dan pembuktian risiko

| Tahap | Mode | Jalur | Lanjut jika |
|---|---|---|---|
| 1A | **Paralel** (4) | data: 1.1 · backend: 1.2 · ui: 1.6 · engine: 1.7 | 1.1 lulus. **Jika gagal, berhenti dan rancang ulang** |
| 1B | **Serial** | backend: 1.3 | pgTAP lulus |
| 1C | **Paralel** (3) | backend: 1.4a → 1.5 · ui: 1.4b · data: 1.8 | Semua lulus |
| 1D | **Serial** | ui: 1.9 → reviewer | Gerbang 1 |

Alasan: 1.6 dan 1.7 tetap terpakai walaupun 1.1 gagal, jadi aman jalan bersamaan. 1.3 sendirian karena login, key, dan penyimpanan semuanya bergantung pada skema.

- [ ] 1.1 **Risiko:** DuckDB WASM dengan `.wasm.gz`, ekstensi parquet sendiri, dan CSP aktif. Uji Chrome, Firefox, Safari (WebKit)
- [ ] 1.2 **Risiko:** Vercel AI SDK di Edge Function untuk setiap penyedia
- [x] 1.3 Migrasi awal, RLS, kebijakan Storage, pgTAP, klien dan tipe di `packages/api`
- [x] 1.4a Auth email dan kata sandi (K21), trigger `profiles`
- [x] 1.4b Layar Masuk dan penjaga rute
- [x] 1.5 Fungsi `ai-key`: enkripsi, tes, hapus
- [x] 1.6 Token jadi `@theme` Tailwind, font dibundel, komponen dasar
- [x] 1.7 `readWorkbook` untuk .xlsx, .xls, .csv dan 5 fixture pertama
- [x] 1.8 Excel ke Parquet, unggah, unduh, query
- [x] 1.9 E2E dua pengguna

**Gerbang 1:** pengguna A upload file, login di browser lain, dan datanya masih ada. Pengguna B tidak bisa melihatnya.

### Gelombang 2: Upload sampai dashboard

| Tahap | Mode | Jalur | Lanjut jika |
|---|---|---|---|
| 2A | **Paralel** (4) | engine: 2.1 · data: 2.4 · ui: 2.5 · backend: 2.9 | Semua lulus |
| 2B | **Paralel** (2) | engine: 2.2 · ui: 2.6 | Semua lulus |
| 2C | **Paralel** (2) | engine: 2.3a · ui: 2.7 | 2.3a disetujui lead sebagai contoh |
| 2D | **Paralel** (4) | 3 jalur template: 2.3b · ui: 2.8 | Semua lulus |
| 2E | **Serial** | engine: 2.3c → ui: 2.10 → reviewer | Gerbang 2 |

Alasan: 2.1 → 2.2 → 2.3 memang berurutan. Template pertama dibuat sendirian supaya bentuknya benar sebelum digandakan. Jalur template 2.3b hanya membuat file miliknya dan **tidak menyentuh** `sinonim.json`. Usulan sinonim digabung satu kali di 2.3c.

- [x] 2.1 Deteksi area, baris judul, baris dibuang, tipe, peran, skor keyakinan
- [x] 2.2 Pencocokan template, sinonim, sidik jari, `ikatTemplate`, `dashboardOtomatis`
- [x] 2.3a Template Penjualan harian, contoh file, file berantakan, dan script pembuat data
- [x] 2.3b Tujuh template lain. Jalur 1: Penjualan per cabang, Penjualan menu. Jalur 2: Stok gudang, Stok masuk dan keluar. Jalur 3: Arus kas, Absensi karyawan, Pembayaran SPP
- [x] 2.3c Gabung sinonim, uji silang semua template
- [x] 2.4 Query builder untuk semua jenis MVP, filter, perbandingan periode, cache
- [x] 2.5 Komponen grafik ECharts, KpiCard, ChartCard, tabel virtual
- [x] 2.6 Layar 01, 02, dan Dashboard saya
- [x] 2.7 Layar 03, 04, dan Rapikan minimal
- [x] 2.8 Layar 06 tersambung ke data
- [x] 2.9 Kuota di server, RPC `padatkan_sheet`
- [x] 2.10 E2E upload sampai dashboard untuk setiap template

**Gerbang 2:** semua contoh file template menjadi dashboard lewat e2e. File berantakan setiap template terbaca benar.

### Gelombang 3: Melengkapi MVP

| Tahap | Mode | Jalur | Lanjut jika |
|---|---|---|---|
| 3A | **Paralel** (4) | data: 3.1a → 3.4a · engine: 3.2 · backend: 3.3a → 3.5a · ui: 3.7a | Semua lulus |
| 3B | **Paralel** (2) | ui 1: 3.1b → 3.4c · ui 2: 3.3b → 3.5b → 3.4b | Semua lulus |
| 3C | **Serial** | ui: 3.7b → 3.6 | Semua lulus |
| 3D | **Serial** | ui: 3.8 → reviewer | Gerbang 3 |

Alasan: mesin dan server dikerjakan dulu, layarnya menyusul tanpa data tiruan. Dua jalur UI di 3B aman karena ui 1 memegang dashboard dan galeri, sedangkan ui 2 memegang semua rute `/pengaturan` dan menu akun. Komponen baru di `packages/ui` hanya ditambah ui 1. PWA terakhir karena service worker menyimpan hasil akhir semua layar.

- [x] 3.1a Edit dan tambah baris, pemadatan, upload ulang
- [ ] 3.1b Tabel yang bisa diedit, ringkasan upload ulang, tombol export
- [x] 3.2 Export Excel. Mulai dengan SheetJS, tambah ExcelJS hanya jika butuh gaya sel
- [x] 3.3a Fungsi `ai` untuk "Usulkan struktur", batas per jam dan per bulan
- [ ] 3.3b Layar 10 dan tombol "Usulkan struktur"
- [x] 3.4a Cadangan .zip: unduh dan pulihkan
- [ ] 3.4b Layar 12
- [ ] 3.4c Layar 09
- [x] 3.5a Fungsi `akun` (hapus)
- [ ] 3.5b Menu akun dan dialog hapus akun
- [ ] 3.6 PWA. Saat offline, dashboard yang sudah di cache bisa dibaca tapi tidak bisa diedit
- [x] 3.7a Landing dan kebijakan privasi
- [ ] 3.7b `/demo`
- [ ] 3.8 E2E edit, export, cadangan, AI (penyedia tiruan), hapus akun

**Gerbang 3:** semua alur MVP lulus e2e, dan temuan "blokir" dan "penting" dari reviewer sudah beres.

### Gelombang 4: Rilis

| Tahap | Mode | Jalur | Lanjut jika |
|---|---|---|---|
| 4A | **Paralel** (2) | engine: 4.1 · dokumen: 4.5 | 10 file uji (K17) berhasil |
| 4B | **Serial** | data: 4.2 | Target tercapai |
| 4C | **Serial** | reviewer: 4.3 → perbaikan → reviewer | Tanpa temuan "blokir" |
| 4D | **Serial** | lead bersama pengguna: 4.4 | T1, T2, T3, dan T6 terjawab |

Alasan: perbaikan performa bisa mengubah kode, jadi tinjauan keamanan dilakukan setelahnya, pada kode yang benar benar akan dirilis.

- [ ] 4.1 10 file uji sesuai K17 jadi dashboard tanpa bantuan. Setiap kegagalan menjadi fixture
- [ ] 4.2 Performa: 50 ribu baris sampai Cek data di bawah 5 detik, query di bawah 300 ms, 100 ribu baris tidak kehabisan memori
- [ ] 4.3 Tinjauan keamanan penuh dan aksesibilitas
- [ ] 4.4 Turnstile (K22), staging, produksi, backup mingguan, dan uji pemulihan backup
- [ ] 4.5 README, panduan pengguna, SECURITY, CONTRIBUTING

Fase 2 dan 3 mengikuti RI bagian 16. Susun gelombangnya setelah MVP dipakai orang.

---

## 7. Cara memulai

Buka sesi Claude Code di folder proyek, lalu:

| Perintah | Hasil |
|---|---|
| `/team kerjakan plan ini` | Dari tugas pertama yang belum dicentang sampai Gelombang 4 |
| `/team lanjut` | Meneruskan setelah sesi terputus, berdasarkan `docs/STATUS.md` |
| `/team gelombang 1` | Satu gelombang saja |
| `/team tugas 2.3` | Satu tugas beserta dependensinya |

`/team` memeriksa bagian 1.2 sebelum setiap gelombang. Jika ada pertanyaan yang belum terjawab, kamu ditanya dulu sebelum agent mulai bekerja.

Pembagian model, batas izin, dan syarat berhenti ada di `.claude/skills/team/SKILL.md`.
