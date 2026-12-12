# Status

Ingatan antar sesi untuk `/team`. Urutan kerja dan keputusan ada di `PLAN-EKSEKUSI.md`.

**Posisi:** Gelombang 1, tahap 1A (1.1, 1.2, 1.6, 1.7) di branch `gelombang-1`.

## Yang perlu diketahui

- Supabase CLI 3.6 memakai `supabase/config.jsonc`, bukan `config.toml`
- `auto_expose_new_tables` dimatikan, jadi setiap tabel butuh grant eksplisit
- `routeTree.gen.ts` dibuat oleh build, jadi build dijalankan sebelum typecheck
- `HasilDeteksi.baris` berisi nilai yang belum dikonversi. Konversi lewat `konversiNilai` di core, supaya pengguna bisa mengganti tipe kolom tanpa membaca ulang file
- Persen disimpan sebagai pecahan: 12,5% adalah 0.125
- Id kolom unik per sheet (`c_...`), bukan global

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
