# Status

Ingatan antar sesi untuk `/team`. Urutan kerja dan keputusan ada di `PLAN-EKSEKUSI.md`.

**Posisi:** Gelombang 3 di branch `gelombang-1`. 3A, 3B, dan 3C selesai, berikutnya 3D (3.8 dan reviewer). Bukti akhir 1.1 dan 1.2 masih menunggu akun pengguna. Semua agent memakai `sonnet` atau `haiku` (K23). Reviewer akhir gelombang 2 belum dijalankan.

**Tayang (versi uji coba):** aplikasi `https://tampak.pages.dev`, halaman depan `https://tampak-landing.pages.dev`, Supabase region Jepang. Deploy manual lewat workflow Deploy, environment `Tampak`.

## Yang perlu diketahui

- Supabase CLI 3.6 memakai `supabase/config.jsonc`, bukan `config.toml`
- `auto_expose_new_tables` dimatikan, jadi setiap tabel butuh grant eksplisit
- `routeTree.gen.ts` dibuat oleh build, jadi build dijalankan sebelum typecheck
- `DetectionResult.rows` berisi nilai yang belum dikonversi. Konversi lewat `convertValue` di core, supaya pengguna bisa mengganti tipe kolom tanpa membaca ulang file
- Persen disimpan sebagai pecahan: 12,5% adalah 0.125
- Id kolom unik per sheet (`c_...`), bukan global
- Impor `z` di kontrak selalu dari `contracts/zod.ts`, yang mematikan JIT Zod demi CSP
- Sel tanggal yang juga berisi jam hanya menyimpan tanggalnya di MVP
- Batas 100 ribu baris dihitung termasuk baris judul, dan hanya untuk sheet yang terlihat
- xlsx 10 kolom: 50 ribu baris = 7,1 MB dan 1,6 detik, 100 ribu baris = 14,3 MB dan 3 detik (diukur di Node, bukan browser)
- Tes: `pnpm test` (unit), `pnpm test:functions` (Deno), `pnpm test:browser` (DuckDB di tiga browser, sekitar 2,5 menit)
- 1.1: unduhan pertama sekitar 9,1 MB. Cache file DuckDB dimatikan karena mencampur isi lama dan baru. `vectorFromArray` dan `tableFromArrays` dari Arrow dilarang karena memakai `new Function`
- 1.2: start dingin 340 sampai 470 ms, CPU di bawah 0,7 detik. Bundel fungsi 30 MB mentah, dan batas Supabase belum pasti menghitung yang mana
- `functions serve` mengambil alih kontainer edge runtime dan menghapusnya saat berhenti
- `pnpm supabase test db` menguji skema, `pnpm test:integration` menguji `packages/api`. Keduanya butuh Docker dan tidak ikut `pnpm test`
- `ai_usage`: secret key boleh `select`, `insert`, dan `update` untuk jumlah token
- Fungsi `ai-key` butuh `supabase/functions/.env` (contoh di `.env.example`). Batas AI ada di `functions/_shared/limits.ts`, pakai lagi untuk fungsi `ai`. Bulan dihitung menurut WIB
- Tes key yang berhasil dicatat di `ai_usage` dengan 0 token
- Jalur simpan `ai-key` belum pernah diuji dengan key asli
- Deploy wajib mengisi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`
- `vite preview` mengirim CSP dari `_headers`, jadi `pnpm e2e` berjalan di bawah CSP. e2e akun butuh `supabase start`

- Alur upload: `/upload` membaca file, `lib/draft.ts` membawanya di memori ke `/cek`, baru disimpan setelah dikonfirmasi
- Belum ada: cache OPFS, filter per kategori, centang pilih sheet di layar unggah
- Belum diuji di browser: file banyak sheet, simpan setelah mengubah baris judul atau area, gagal simpan
- Baris judul dan area hasil Rapikan belum diingat untuk upload berikutnya, butuh perubahan kontrak `Template`

- Usulan AI: maksimal 200 kolom, nama kolom 200 karakter, isi sel 100 karakter. Panggilan gagal tetap dihitung
- Hapus akun: upload besar dari tab lain yang selesai tepat setelah pembersihan bisa menyisakan file yatim
- Belum diuji dengan OpenRouter asli apakah model bawaan punya penyedia yang lolos `data_collection: "deny"`
- Halaman privasi masih berisi `[EMAIL]`, `[TANGGAL BERLAKU]`, `[WILAYAH SERVER]`, `[LAMA SIMPAN CADANGAN]`. Deploy butuh `VITE_APP_URL` dan `VITE_REPO_URL`. Klaimnya dicek ulang setelah 3B

- Layar 3B belum punya e2e sendiri, itu tugas 3.8. Ganti data belum diuji pada 100 ribu baris. Edit belum dimatikan saat offline (3.6)
- Aplikasi belum menautkan kebijakan privasi (alamat landing belum ada) dan email data pribadi (T1)

- PWA (3.6): service worker tulisan sendiri di `apps/web/pwa`, salinan data per akun di Cache Storage (`lib/offline.ts`). Hanya diuji di Chromium, pengguna menguji offline sendiri. e2e 3C tidak dijalankan di Firefox dan WebKit

## Menunggu pengguna

| Hal | Untuk |
|---|---|
| API key AI | Bukti akhir 1.2. Caranya di `supabase/README.md`, perintah `prove real` |
| Akun Cloudflare | Bukti akhir 1.1 |
| Akun Supabase | 4.4 |

## Masalah terbuka

- CI belum menjalankan pgTAP, tes integrasi, dan e2e
- File uji 4.1 dibuat sendiri (K17), jadi belum membuktikan file milik orang lain pasti terbaca
