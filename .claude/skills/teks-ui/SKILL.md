---
name: teks-ui
description: Aturan menulis teks yang dilihat pengguna Tampak. Pakai saat menulis atau mengubah label, tombol, pesan galat, keadaan kosong, template, email, atau landing page.
---

# Teks UI Tampak

Pembacanya pemilik toko, admin, dan guru. Mereka paham Excel, bukan istilah teknis.

## Aturan

- Bahasa Indonesia, sapaan "kamu", singkat
- **Tanpa tanda hubung**: "rata rata", "e wallet", "satu per satu". Boleh hanya di kode, alamat, dan API key
- Tanpa tanda seru dan kata superlatif
- Tombol diawali kata kerja: "Upload file Excel", "Konfirmasi dan buat dashboard"
- Istilah tetap: upload, dashboard, sheet, template, export, baris judul, peran kolom, API key
- Jangan munculkan istilah internal: Parquet, query, RLS, token login, cache, worker, sinkronisasi

## Angka dan tanggal

`12.480` · `94,5%` · `Rp 1.500.000` · `Rp 84,2 jt` · `Rp 2,48 M` · `22/11/2026`

Pakai fungsi format bersama di `packages/core`. Jangan memanggil `toLocaleString` langsung di komponen.

## Pesan galat

Sebut apa yang terjadi, lalu apa yang harus dilakukan. Jangan menyalahkan pengguna dan jangan menampilkan galat mentah.

| Kurang | Pakai |
|---|---|
| Error: file encrypted | File ini terkunci kata sandi. Buka di Excel, hapus kata sandinya, lalu upload lagi. |
| Upload gagal! | Upload terputus. Periksa koneksi internet, lalu coba lagi. |
| Kolom tidak valid | Ada 3 sel di kolom Harga yang berisi teks. Periksa baris 14, 27, dan 90. |

## Keadaan kosong

Jelaskan apa yang akan muncul di sana dan beri satu tombol: "Belum ada dashboard. Upload file Excel untuk membuat yang pertama."

## Klaim harus benar

Data disimpan di server Supabase, dan fitur AI mengirim contoh data ke penyedia AI. Jangan menulis "data tetap di komputermu" atau "tidak dikirim ke mana pun", walaupun ada di file desain.
