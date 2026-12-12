# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Penyedia AI

Butuh `pnpm supabase start` hanya untuk perintah `bukti`. Semua perintah dijalankan dari root repo.

| Perintah | Guna |
|---|---|
| `pnpm exec deno task --config supabase/functions/_shared/deno.json cek` | Cek tipe |
| `pnpm exec deno task --config supabase/functions/_shared/deno.json tes` | Tes unit dengan server tiruan |
| `pnpm exec deno task --config supabase/functions/_shared/deno.json bukti` | Uji di Edge Runtime lokal, semua penyedia ke server tiruan |
| `pnpm exec deno task --config supabase/functions/_shared/deno.json bukti asli` | Uji di Edge Runtime lokal ke penyedia sungguhan. Berbayar, sangat kecil |

`bukti asli` membaca key dari `TAMPAK_UJI_KEY_ANTHROPIC`, `_OPENAI`, `_GEMINI`, `_DEEPSEEK`, `_GLM_GLOBAL`, `_GLM_CHINA`, dan `_OPENROUTER`. Penyedia yang key-nya kosong dilewati. Isi dengan `read -rs` supaya key tidak masuk riwayat terminal:

```bash
read -rs TAMPAK_UJI_KEY_ANTHROPIC && export TAMPAK_UJI_KEY_ANTHROPIC
```

`bukti` mengambil alih kontainer edge runtime milik stack dan menghapusnya di akhir. `functions serve` berikutnya membuatnya lagi.

- `deno.json` setiap fungsi memakai versi paket yang sama dengan `functions/_shared/deno.json`, dan memetakan `contracts/zod` ke `contracts/zod.ts`. Tes gagal jika versinya berbeda
- `AI_HOST_DIIZINKAN` mengganti daftar host penyedia. Isinya nama host publik dipisah koma, tanpa `https://` dan tanpa port
