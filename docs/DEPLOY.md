# Deploy

Lewat GitHub Actions (`.github/workflows/deploy.yml`): database dan fungsi ke Supabase, aplikasi dan
halaman depan ke Cloudflare Pages. Workflow ini belum pernah dijalankan.

## 1. Sekali saja: Supabase

1. Buat project di supabase.com, region Singapore. Catat password database.
2. Authentication: matikan **Confirm email**, panjang password minimal 8.
3. Catat **Project ref**, **Project URL**, dan **Publishable key** (`sb_publishable_...`).
4. Buat access token di Account, Access Tokens.
5. Pasang secret fungsi dari komputermu (atau di dashboard, Edge Functions, Secrets):

```bash
pnpm supabase login
pnpm supabase secrets set --project-ref <ref> TAMPAK_KEK_V1="$(openssl rand -base64 32)"
pnpm supabase secrets set --project-ref <ref> TAMPAK_APP_ORIGINS=https://<alamat-aplikasi>
```

`TAMPAK_KEK_V1` mengenkripsi API key pengguna. Simpan salinannya di pengelola password. Kalau
hilang atau diganti, key yang sudah tersimpan tidak bisa dibuka.

## 2. Sekali saja: Cloudflare

```bash
pnpm exec wrangler login
pnpm exec wrangler pages project create tampak --production-branch main
pnpm exec wrangler pages project create tampak-landing --production-branch main
```

Kalau nama `tampak` sudah dipakai orang lain, Cloudflare memberi alamat berakhiran acak. Pakai alamat
yang tertulis di keluarannya. Buat API token dengan izin **Cloudflare Pages: Edit**, dan catat
Account ID.

## 3. Sekali saja: GitHub

Settings, Environments, environment `Tampak`. Isi Environment secrets dan Environment variables:

| Secrets | Isi |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Access token Supabase |
| `SUPABASE_DB_PASSWORD` | Password database |
| `CLOUDFLARE_API_TOKEN` | API token Cloudflare |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID Cloudflare |

| Variables | Isi |
|---|---|
| `SUPABASE_PROJECT_REF` | Project ref |
| `VITE_SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `VITE_APP_URL` | Alamat aplikasi, misalnya `https://tampak.pages.dev` |
| `VITE_REPO_URL` | Alamat repo, boleh kosong |

Secret key Supabase tidak perlu diisikan di mana pun.

## 4. Menjalankan

Actions, **Deploy**, **Run workflow**, pilih branch `main`. Jalankan setelah CI hijau.

## Sebelum dibuka untuk umum

Ini baru cukup untuk mencoba sendiri. Yang belum ada (plan tahap 4):

- Turnstile untuk menahan bot (K22)
- Backup mingguan dan uji pemulihannya
- Isian `[EMAIL]`, `[TANGGAL BERLAKU]`, `[WILAYAH SERVER]`, `[LAMA SIMPAN CADANGAN]` di halaman privasi
- Tinjauan keamanan penuh
