# Tampak

Web app: upload Excel, cek data, jadi dashboard. Untuk orang yang tidak bisa coding.

- `docs/PLAN-EKSEKUSI.md`: urutan kerja, pemilik file, kontrak, koreksi. **Menang jika berbeda dengan dokumen lain**
- `docs/RENCANA-IMPLEMENTASI.md`: spesifikasi lengkap. Baca bagian yang relevan saja
- `design/DESIGN.md` dan `design/screens/`: acuan tampilan

## Aturan yang tidak boleh dilanggar

- Server menyimpan, browser menghitung. Data baris tidak masuk PostgreSQL, kecuali `row_edits`
- Secret key Supabase dan API key AI tidak pernah sampai ke frontend, log, atau pesan galat
- Setiap tabel baru: RLS aktif, grant eksplisit, dan tes pgTAP di perubahan yang sama
- SQL DuckDB hanya dari query builder di `packages/data`. AI menghasilkan `WidgetSpec`, bukan SQL
- `packages/core` berisi fungsi murni: tanpa I/O, DOM, atau React
- Frontend tidak memuat script, font, atau WASM dari pihak ketiga. Satu satunya pengecualian adalah Turnstile
- Jangan tampilkan tombol untuk fitur yang belum jadi

## Batas MVP

File 10 MB dan 100 ribu baris, kuota 15 MB per pengguna, 60 panggilan AI per jam. Angka lain di RI dan desain sudah tidak berlaku.

Ada hal yang belum ditentukan? Cek plan bagian 1. Jika tidak ada di sana dan jawabannya mengubah perilaku, data, biaya, atau privasi: tanyakan, jangan menebak.

## Konvensi

- Teks tampilan mengikuti skill `teks-ui`
- Semua kode berbahasa Inggris: nama, file, komentar, tes, kolom database, dan isi JSON. Bahasa Indonesia hanya untuk teks yang dibaca pengguna. Istilahnya ada di plan bagian 3
- Kontrak di `packages/core/src/contracts` hanya diubah oleh lead
- Sebelum menyatakan tugas selesai, jalankan skill `cek-selesai`
