<div align="center">

# Tampak

### File Excel kamu, jadi dashboard dalam hitungan menit

Tanpa rumus, tanpa pivot table, tanpa coding.

[**Coba demo, tanpa daftar**](https://tampak.pages.dev/demo) · [**Buka aplikasi**](https://tampak.pages.dev) · [**Halaman depan**](https://tampak-landing.pages.dev)

[![CI](https://github.com/egiwibowo13/tampak/actions/workflows/ci.yml/badge.svg)](https://github.com/egiwibowo13/tampak/actions/workflows/ci.yml)
[![Lisensi: AGPL-3.0](https://img.shields.io/badge/lisensi-AGPL--3.0-blue)](LICENSE)

<img src="docs/images/demo.png" alt="Dashboard penjualan harian di Tampak: kartu omzet dan transaksi, grafik omzet per hari, produk terlaris" width="820">

</div>

## Cara kerjanya

| 1. Upload | 2. Cek data | 3. Dashboard |
|---|---|---|
| Pilih file `.xlsx`, `.xls`, atau `.csv` | Tampak menebak judul kolom, tipe data, dan template yang cocok. Kamu tinggal memastikan | Angka utama, grafik, dan tabel langsung jadi |

Laporan yang berantakan juga bisa: judul di atas tabel, header bertingkat, baris subtotal, dan catatan dikenali otomatis.

## Coba sekarang

**Paling cepat:** buka [demo](https://tampak.pages.dev/demo), pilih contoh, selesai. Tidak perlu akun.

**Dengan file sendiri:** [daftar dengan email](https://tampak.pages.dev), lalu upload file Excel. Belum punya file yang pas? Unduh salah satu contoh ini (semua datanya rekaan):

| Template | Isinya | Contoh file |
|---|---|---|
| Penjualan harian | Omzet, transaksi, produk terlaris | [Unduh](https://github.com/egiwibowo13/tampak/raw/main/packages/templates/samples/daily-sales.xlsx) |
| Penjualan per cabang | Omzet dan capaian target | [Unduh](https://github.com/egiwibowo13/tampak/raw/main/packages/templates/samples/branch-sales.xlsx) |
| Penjualan menu | Menu terlaris untuk warung dan kafe | [Unduh](https://github.com/egiwibowo13/tampak/raw/main/packages/templates/samples/menu-sales.xlsx) |
| Stok gudang | Barang menipis dan stok per lokasi | [Unduh](https://github.com/egiwibowo13/tampak/raw/main/packages/templates/samples/warehouse-stock.xlsx) |
| Stok masuk dan keluar | Pergerakan barang | [Unduh](https://github.com/egiwibowo13/tampak/raw/main/packages/templates/samples/stock-in-out.xlsx) |
| Arus kas | Pemasukan, pengeluaran, saldo | [Unduh](https://github.com/egiwibowo13/tampak/raw/main/packages/templates/samples/cash-flow.xlsx) |
| Absensi karyawan | Hadir, izin, sakit | [Unduh](https://github.com/egiwibowo13/tampak/raw/main/packages/templates/samples/attendance.xlsx) |
| Pembayaran SPP | Sudah bayar dan tunggakan | [Unduh](https://github.com/egiwibowo13/tampak/raw/main/packages/templates/samples/tuition-payments.xlsx) |

> [!IMPORTANT]
> Tampak masih **versi uji coba**. Jangan upload data yang sensitif atau data pribadi orang lain. Belum ada pemulihan kata sandi, dan data bisa saja direset selama pengembangan. Simpan selalu file Excel aslinya.

## Fitur

- **Dashboard otomatis** dengan 8 template, atau atur struktur sendiri
- **Filter periode** dan perbandingan dengan bulan sebelumnya
- **Edit langsung di web**: ubah sel, tambah baris, atau ganti data dengan file baru
- **Export ke Excel**, plus cadangan `.zip` yang bisa dipulihkan
- **Bisa dipasang seperti aplikasi**, dan dashboard yang pernah dibuka terbaca tanpa internet
- **Usulan struktur dengan AI**, opsional, memakai API key milik kamu sendiri

<div align="center">
<img src="docs/images/demo-mobile.png" alt="Demo Tampak di layar ponsel" width="260">
</div>

Batas saat ini: file 10 MB, 100 ribu baris, penyimpanan 15 MB per pengguna, dan 60 panggilan AI per jam.

## Privasi

- File Excel dibaca di browser kamu. File aslinya tidak dikirim ke server
- Data yang kamu konfirmasi disimpan di Supabase (Jepang). Aturan akses per baris memisahkan data antar akun
- API key AI disimpan terenkripsi dan tidak pernah dikirim balik ke browser
- AI hanya menerima nama kolom dan 20 baris contoh, dan hanya saat kamu memintanya
- Akun dan seluruh datanya bisa kamu hapus sendiri

Selengkapnya di [kebijakan privasi](https://tampak-landing.pages.dev/privasi/).

## Ada masalah atau saran?

Buat [issue](https://github.com/egiwibowo13/tampak/issues). Kalau menyertakan file contoh, pastikan tidak berisi data asli.

## Untuk developer

React, TanStack Router, Tailwind, DuckDB WASM, Apache ECharts, dan Supabase. Di-hosting di Cloudflare Pages.

<details>
<summary><b>Susunan kode, cara menjalankan, tes, dan deploy</b></summary>

### Susunan kode

| Folder | Isi |
|---|---|
| `apps/web` | Aplikasi (React, TanStack Router, Tailwind) |
| `apps/landing` | Halaman depan dan kebijakan privasi |
| `packages/core` | Kontrak data dan logika murni: deteksi tabel, pencocokan template |
| `packages/excel` | Membaca dan menulis file Excel |
| `packages/data` | Mesin data di browser (DuckDB WASM di Web Worker) |
| `packages/api` | Akses Supabase |
| `packages/ui` | Komponen tampilan |
| `packages/templates` | Template dashboard, sinonim, dan contoh file |
| `supabase/` | Migrasi, tes database, dan Edge Function |

### Menjalankan di komputer

Butuh Node 22.12 atau lebih baru, pnpm 10, dan Docker.

```bash
pnpm install
cp supabase/functions/.env.example supabase/functions/.env
# isi TAMPAK_KEK_V1 di file itu dengan hasil: openssl rand -base64 32
pnpm supabase start
pnpm supabase status
```

Salin contoh variabel aplikasi:

```bash
cp apps/web/.env.example apps/web/.env.local
pnpm supabase status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY)='
```

Isikan `API_URL` ke `VITE_SUPABASE_URL` dan `PUBLISHABLE_KEY` ke `VITE_SUPABASE_PUBLISHABLE_KEY`
di `apps/web/.env.local`.

Lalu:

```bash
pnpm dev
```

Mode offline hanya aktif di hasil build: `pnpm --filter @tampak/web build && pnpm --filter @tampak/web preview`.

### Tes

| Perintah | Isi | Butuh |
|---|---|---|
| `pnpm lint && pnpm typecheck && pnpm test` | Lint, tipe, dan unit test | |
| `pnpm test:functions` | Edge Function (Deno) | |
| `pnpm test:browser` | Mesin data di tiga browser | Browser Playwright |
| `pnpm supabase test db` | Skema dan aturan akses (pgTAP) | Supabase lokal |
| `pnpm test:integration` | `packages/api` dengan dua pengguna | Supabase lokal |
| `pnpm e2e` | Alur pengguna di tiga browser | Supabase lokal, browser Playwright |

Browser Playwright dipasang sekali dengan `pnpm exec playwright install`.

### Variabel untuk deploy

| Variabel | Untuk |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Wajib untuk aplikasi |
| `VITE_APP_URL` | Alamat aplikasi, dipakai tombol di halaman depan |
| `VITE_REPO_URL` | Alamat repo. Kalau kosong, tautan GitHub disembunyikan |

Secret untuk Edge Function dijelaskan di [supabase/README.md](supabase/README.md).

### Dokumen

- [docs/PLAN-EKSEKUSI.md](docs/PLAN-EKSEKUSI.md): urutan kerja dan keputusan
- [docs/RENCANA-IMPLEMENTASI.md](docs/RENCANA-IMPLEMENTASI.md): spesifikasi
- [design/DESIGN.md](design/DESIGN.md): acuan tampilan
- [docs/DEPLOY.md](docs/DEPLOY.md): deploy lewat GitHub Actions

</details>

## Lisensi

[AGPL-3.0](LICENSE)
