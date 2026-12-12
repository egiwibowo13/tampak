---
name: duckdb-wasm
description: Memakai DuckDB WASM di Tampak. Pakai untuk memuat WASM, ekstensi Parquet, OPFS, query builder WidgetSpec ke SQL, edit baris, atau masalah performa di packages/data.
---

# DuckDB WASM

## Memuat (dicek Desember 2026, versi 1.33.1-dev57.0, mesin v1.5.4)

- **Kunci versi persis**, tanpa `^`. Tag `latest` di npm adalah build dev, dan ekstensi harus cocok dengan versi mesinnya
- `duckdb-eh.wasm` 34 MiB, melebihi batas 25 MiB per file di Cloudflare Pages. Build menghasilkan `.wasm.gz` (7,7 MiB), lalu browser membukanya dengan `DecompressionStream` menjadi blob bertipe `application/wasm`
- `parquet` **tidak termasuk** di dalam WASM. Tanpa pengaturan, DuckDB mengunduhnya dari `extensions.duckdb.org`, yang diblokir CSP dan gagal saat offline. Simpan sendiri:

```
sumber : https://extensions.duckdb.org/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm
tujuan : /duckdb-ext/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm
```
```sql
SET custom_extension_repository = 'https://<origin>/duckdb-ext';
LOAD parquet;
```

  Jalur muat ini belum dibuktikan di browser. Itu isi tugas 1.1
- `icu` (6 MB) tidak dibutuhkan: `date_trunc` dan `strftime` pada tipe `DATE` jalan tanpanya. Simpan tanggal sebagai `DATE`, hindari `TIMESTAMPTZ`
- Pakai bundle `eh`, bukan `coi`. Dengan begitu COOP dan COEP tidak diperlukan
- Muat hanya saat dibutuhkan, dan simpan di cache service worker. Batas precache Workbox 2 MiB, jadi pakai runtime caching
- CSP: `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `connect-src 'self' blob:` ditambah domain Supabase

## Query builder

- Nilai filter selalu menjadi parameter prepared statement
- Nama kolom tidak bisa menjadi parameter. Cari id kolom di daftar kolom sheet, tolak jika tidak ada, lalu kutip: `'"' + nama.replaceAll('"', '""') + '"'`
- Simpan kolom di Parquet dengan id (`c_<id>`), bukan nama dari Excel. Nama tampilan diambil dari metadata, jadi mengganti nama kolom tidak menulis ulang Parquet
- `rasio`: `a / nullif(b, 0)`, dihitung dari agregat dan bukan rata rata rasio per baris
- Ukuran dengan filter: `sum(x) filter (where ...)`
- Grafik waktu: isi periode kosong supaya garis tidak menyambung melewati bulan tanpa data
- `bandingkan`: periode lalu punya panjang yang sama. Jika datanya tidak ada, hasilnya `null`, bukan naik 100%
- `batas` selalu disertai urutan kedua yang tetap supaya hasilnya stabil
- `COUNT` dan `SUM` bilangan bulat kembali sebagai BigInt atau tipe besar. Ubah ke number di batas worker

## Edit baris dan cache

- Parquet memuat `_row_id` (tetap selama baris hidup) dan `_source` (`excel` atau `web`)
- `row_edits` diterapkan berurutan menurut `dibuat_pada`, lalu id
- Pemadatan: tulis Parquet versi baru, unggah, panggil RPC `padatkan_sheet`, baru hapus versi lama. Jika RPC menolak karena versi berubah, hapus file yang baru diunggah dan muat ulang
- Upload ulang mengganti baris `excel` dan mempertahankan baris `web`. Edit atas baris `excel` hilang, jadi beri tahu pengguna jumlahnya sebelum konfirmasi
- Cache OPFS berkunci `user_id/sheet_id/versi`. Hapus semuanya saat keluar akun, karena komputer bisa dipakai bersama
- OPFS bisa gagal (mode penyamaran, kuota habis). Jatuh ke unduhan biasa, jangan galat
