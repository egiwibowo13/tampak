# Status

Ingatan antar sesi untuk `/team`. Urutan kerja dan keputusan ada di `PLAN-EKSEKUSI.md`.

**Posisi:** Gelombang 1, tahap 1A di branch `gelombang-1`. 1.6 dan 1.7 selesai, 1.1 dan 1.2 berjalan.

## Yang perlu diketahui

- Supabase CLI 3.6 memakai `supabase/config.jsonc`, bukan `config.toml`
- `auto_expose_new_tables` dimatikan, jadi setiap tabel butuh grant eksplisit
- `routeTree.gen.ts` dibuat oleh build, jadi build dijalankan sebelum typecheck
- `HasilDeteksi.baris` berisi nilai yang belum dikonversi. Konversi lewat `konversiNilai` di core, supaya pengguna bisa mengganti tipe kolom tanpa membaca ulang file
- Persen disimpan sebagai pecahan: 12,5% adalah 0.125
- Id kolom unik per sheet (`c_...`), bukan global
- Impor `z` di kontrak selalu dari `contracts/zod.ts`, yang mematikan JIT Zod demi CSP
- Fungsi format angka, Rupiah, persen, tanggal, dan ukuran file ada di `packages/core/src/format`. `Dropzone` masih memakai `formatMb` lokal, ganti saat mengerjakan 2.6
- Sel tanggal yang juga berisi jam hanya menyimpan tanggalnya di MVP
- Batas 100 ribu baris dihitung termasuk baris judul, dan hanya untuk sheet yang terlihat
- xlsx 10 kolom: 50 ribu baris = 7,1 MB dan 1,6 detik, 100 ribu baris = 14,3 MB dan 3 detik (diukur di Node, bukan browser)

## Menunggu pengguna

| Hal | Untuk |
|---|---|
| API key AI | Bukti akhir 1.2 |
| OAuth client Google | Bukti akhir 1.4 |
| Akun Cloudflare | Bukti akhir 1.1 |
| Akun Supabase dan Resend | 4.4 |
| Username GitHub (T4) | Email commit, sebelum push pertama |

## Masalah terbuka

- File uji 4.1 dibuat sendiri (K17), jadi belum membuktikan file milik orang lain pasti terbaca
