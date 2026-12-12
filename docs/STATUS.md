# Status

Ingatan antar sesi untuk `/team`. Urutan kerja dan keputusan ada di `PLAN-EKSEKUSI.md`.

**Posisi:** Gelombang 1, tahap 1B (1.3) di branch `gelombang-1`. 1A selesai: 1.6 dan 1.7 dicentang, 1.1 dan 1.2 terbukti lokal dan menunggu pengguna untuk bukti akhir.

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
- Tes: `pnpm test` (unit), `pnpm test:fungsi` (Deno), `pnpm test:browser` (DuckDB di tiga browser, sekitar 2,5 menit)
- 1.1: unduhan pertama sekitar 9,1 MB. Cache file DuckDB dimatikan karena mencampur isi lama dan baru. `vectorFromArray` dan `tableFromArrays` dari Arrow dilarang karena memakai `new Function`
- 1.2: start dingin 340 sampai 470 ms, CPU di bawah 0,7 detik. Bundel fungsi 30 MB mentah, dan batas Supabase belum pasti menghitung yang mana
- `functions serve` mengambil alih kontainer edge runtime dan menghapusnya saat berhenti
- Deploy wajib mengisi `VITE_SUPABASE_URL`, kalau tidak CSP memblokir Supabase

## Menunggu pengguna

| Hal | Untuk |
|---|---|
| API key AI | Bukti akhir 1.2. Caranya di `supabase/README.md`, perintah `bukti asli` |
| OAuth client Google | Bukti akhir 1.4 |
| Akun Cloudflare | Bukti akhir 1.1 |
| Akun Supabase dan Resend | 4.4 |
| Alamat noreply persis dari github.com/settings/emails | Memastikan email commit terhubung ke akun, sebelum push pertama |

## Masalah terbuka

- Commit sebelum `a1b83dd` (termasuk) masih memakai email lama. Ganti riwayatnya saat tidak ada agent yang berjalan, sebelum push pertama (K20)
- File uji 4.1 dibuat sendiri (K17), jadi belum membuktikan file milik orang lain pasti terbaca
