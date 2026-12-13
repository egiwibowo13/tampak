# Tampak

Upload file Excel, cek datanya, jadi dashboard. Dibuat untuk orang yang tidak bisa coding.

> Masih dikembangkan dan belum dirilis. Status terakhir ada di [docs/STATUS.md](docs/STATUS.md).

## Yang sudah bisa

- Upload `.xlsx`, `.xls`, atau `.csv`. Judul laporan, baris subtotal, dan catatan dikenali otomatis
- 8 template siap pakai (penjualan, stok, arus kas, absensi, SPP, dan lainnya), atau atur struktur sendiri
- Dashboard berisi angka utama, grafik, tabel, dan filter periode
- Edit dan tambah baris, ganti data dengan file baru, export ke Excel
- Cadangan `.zip` untuk diunduh dan dipulihkan, serta hapus akun permanen
- Demo tanpa akun di `/demo`, dan dashboard yang pernah dibuka bisa dibaca tanpa internet
- Usulan struktur dengan AI, memakai API key milik sendiri (opsional)

Batas saat ini: file 10 MB, 100 ribu baris, penyimpanan 15 MB per pengguna, dan 60 panggilan AI per jam.

## Privasi

- File Excel dibaca di browser. File aslinya tidak dikirim ke server
- Data hasil konfirmasi disimpan di Supabase. Aturan akses per pengguna (RLS) memisahkan data antar akun
- API key AI disimpan terenkripsi di server dan tidak pernah dikirim balik ke browser
- AI hanya menerima nama kolom dan 20 baris contoh, dan hanya saat kamu memintanya

## Susunan kode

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

## Menjalankan di komputer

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

## Tes

| Perintah | Isi | Butuh |
|---|---|---|
| `pnpm lint && pnpm typecheck && pnpm test` | Lint, tipe, dan unit test | |
| `pnpm test:functions` | Edge Function (Deno) | |
| `pnpm test:browser` | Mesin data di tiga browser | Browser Playwright |
| `pnpm supabase test db` | Skema dan aturan akses (pgTAP) | Supabase lokal |
| `pnpm test:integration` | `packages/api` dengan dua pengguna | Supabase lokal |
| `pnpm e2e` | Alur pengguna di tiga browser | Supabase lokal, browser Playwright |

Browser Playwright dipasang sekali dengan `pnpm exec playwright install`.

## Variabel untuk deploy

| Variabel | Untuk |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Wajib untuk aplikasi |
| `VITE_APP_URL` | Alamat aplikasi, dipakai tombol di halaman depan |
| `VITE_REPO_URL` | Alamat repo. Kalau kosong, tautan GitHub disembunyikan |

Secret untuk Edge Function dijelaskan di [supabase/README.md](supabase/README.md).

## Dokumen

- [docs/PLAN-EKSEKUSI.md](docs/PLAN-EKSEKUSI.md): urutan kerja dan keputusan
- [docs/RENCANA-IMPLEMENTASI.md](docs/RENCANA-IMPLEMENTASI.md): spesifikasi
- [design/DESIGN.md](design/DESIGN.md): acuan tampilan

## Lisensi

[AGPL-3.0](LICENSE)
