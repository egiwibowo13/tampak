---
name: deteksi-excel
description: Membaca Excel dan mendeteksi struktur tabel di Tampak. Pakai untuk packages/excel, deteksi area, baris judul, tipe atau peran kolom, sel tanggal dan Rupiah, fixture, dan laporan "file gagal terbaca".
---

# Deteksi Excel

Spesifikasi lengkap: RI bagian 7. Berikut yang mudah salah.

## SheetJS

- Instal dari `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`. Versi npm (0.18.5) sudah lama ditinggalkan
- Baca di Web Worker dengan `{ dense: true, cellNF: true, cellDates: false }`. Ubah nomor seri tanggal sendiri menjadi `YYYY-MM-DD`, supaya zona waktu tidak menggeser tanggal satu hari
- Perhatikan sistem tanggal 1904 (`Workbook.WBProps.date1904`)
- Pada sel merge hanya sel kiri atas yang berisi nilai. Isi ke sel lain hanya untuk baris judul
- `!ref` bisa jauh lebih besar dari isi sebenarnya. Hitung area dari sel yang terisi
- CSV Indonesia sering memakai `;` dan penyandian Windows 1252
- Sheet tersembunyi dilewati, tapi sebutkan ke pengguna

## Angka Indonesia

| Teks | Hasil | Alasan |
|---|---|---|
| `1.500.000` | 1500000 | titik ribuan |
| `12,5` | 12.5 | koma desimal |
| `1.500` | 1500 | format Indonesia lebih dulu |
| `1,234.56` | 1234.56 | titik terakhir setelah koma berarti format Inggris |
| `Rp 980.000,-` | 980000 | akhiran umum di nota |
| `(500.000)` | -500000 | gaya akuntansi |
| `0812...`, `P0012`, NIK, kode pos | teks | nol di depan atau deret panjang adalah kode |

Tentukan format per **kolom**, bukan per sel. Aturan ini hanya untuk sel teks. Sel yang memang bertipe angka jangan diurai ulang.

## Tanggal

- `05/11/2026` dibaca hari lalu bulan. Jika di kolom itu ada nilai kedua di atas 12, formatnya bulan lalu hari. Jika semuanya ambigu, pakai format Indonesia dan turunkan keyakinan
- "Nov 2026", "November 2026", dan "Agt" atau "Agu" diterima. Bulan tanpa hari menjadi tanggal 1

## Jebakan

- Kata "total" dan "jumlah" di kolom pertama belum tentu subtotal. "Total Care Shampoo" adalah produk. Syarat tambahan: kolom lain sebagian besar kosong, atau nilainya sama dengan jumlah baris di atasnya
- Judul "Jumlah" bisa berarti Qty atau nominal. Lihat tipe isinya
- Satu sheet bisa berisi dua tabel berdampingan atau bertumpuk. Ambil yang terbesar, turunkan keyakinan, dan beri tahu pengguna
- Judul kosong menjadi "Kolom C", judul kembar diberi nomor
- Kolom bulan menyamping (Jan, Feb, Mar) adalah tabel pivot. MVP cukup mengenali dan menandai "Perlu dicek"

## Alur kerja

1. Tambah fixture beserta hasil yang diharapkan di `fixtures/<nama>.harapan.json`. Pastikan tesnya gagal
2. Perbaiki aturannya di `core`
3. Jalankan semua fixture

File nyata disamarkan dulu: ganti nama orang, telepon, NIK, alamat, dan nama usaha. Pertahankan susunan, format sel, dan kesalahan penulisannya, karena itulah yang diuji.
