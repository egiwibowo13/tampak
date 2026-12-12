---
name: cek-selesai
description: Gerbang akhir sebelum menyatakan tugas Tampak selesai. Pakai sebelum menandai task complete, melapor selesai, atau commit.
---

# Cek selesai

Jalankan yang sesuai dengan perubahanmu dan baca hasilnya.

| Perubahan | Perintah |
|---|---|
| Semua | `pnpm lint && pnpm typecheck && pnpm test` |
| Frontend, worker, WASM | `pnpm build`, lalu buka di browser |
| `supabase/migrations` | `pnpm supabase db reset && pnpm supabase test db` |
| Alur pengguna | `pnpm e2e` |

Lalu pastikan:
- [ ] Perilaku baru punya tes yang gagal tanpa perubahan ini
- [ ] Tidak ada file yang diubah di luar wilayahmu (`git status`)
- [ ] Tidak ada secret, data pribadi, atau `console.log` sisa
- [ ] Tidak ada tombol mati, dan teks baru mengikuti `teks-ui`
- [ ] Semua kriteria tugas di `docs/PLAN-EKSEKUSI.md` terpenuhi

Jangan melemahkan atau melewati tes supaya lulus. Jika ada yang gagal atau tidak bisa dijalankan (misalnya Docker mati), tugas **belum selesai**: laporkan perintah dan hasilnya.

Lead saja: centang tugas di plan, commit, lalu jalankan `graphify update .`.
