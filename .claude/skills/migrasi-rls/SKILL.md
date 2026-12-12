---
name: migrasi-rls
description: Membuat tabel, migrasi, RLS, kebijakan Storage, dan tes pgTAP di Supabase Tampak. Pakai setiap kali menyentuh supabase/migrations atau supabase/tests.
---

# Migrasi dan RLS

## Pola tabel

```sql
create table public.pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  dashboard_id uuid not null,
  judul text not null,
  urutan int not null default 0,
  unique (id, user_id),
  foreign key (dashboard_id, user_id)
    references public.dashboards (id, user_id) on delete cascade
);
create index on public.pages (user_id);
create index on public.pages (dashboard_id, user_id);

alter table public.pages enable row level security;
revoke all on public.pages from anon, authenticated;
grant select, insert, update, delete on public.pages to authenticated;

create policy "milik sendiri" on public.pages
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
```

- Foreign key gabungan mencegah pengguna menempelkan halaman ke dashboard orang lain. RLS saja tidak mencegahnya
- `(select auth.uid())` dihitung sekali per query, bukan per baris
- Tulis grant secara eksplisit, jangan mengandalkan bawaan proyek

## Tabel dengan aturan khusus

| Tabel | Aturan |
|---|---|
| `profiles` | `select` baris sendiri, `grant update (nama)` saja. `kuota_mb` tidak boleh bisa diubah pengguna. Baris dibuat oleh trigger di `auth.users` |
| `ai_keys` | Tanpa grant dan tanpa kebijakan untuk `anon` dan `authenticated` |
| `ai_usage` | Hanya `select`. Jika bisa dihapus, batas AI bisa direset |
| `templates`, `synonyms` | `select` untuk `user_id is null or user_id = (select auth.uid())`. Tulis hanya baris sendiri |

## Storage

- Bucket `data` privat dengan `file_size_limit` 10 MB. Kuota bawaan 15 MB. Path: `{user_id}/{sheet_id}/v{versi}.parquet`
- Kebijakan mencocokkan `(storage.foldername(name))[1] = (select auth.uid())::text`
- Kuota dihitung dari ukuran asli di `storage.objects` untuk folder pengguna, bukan dari `sheets.ukuran_bytes`. Pengguna bisa kelebihan paling banyak satu file, dan `file_size_limit` membatasi besarnya

## Fungsi SQL

- Bawaan `security invoker`. Jika terpaksa `security definer`: `set search_path = ''`, cek `auth.uid()` di dalamnya, dan cabut `execute` dari `public`
- `padatkan_sheet` menaikkan `versi_data` hanya jika versinya masih sama dengan yang dibaca browser, dan menghapus hanya `row_edits` yang id-nya dikirim. Keduanya dalam satu transaksi. Jika versi berbeda, kembalikan galat dan browser memuat ulang

## Tes pgTAP

Setiap tabel diuji sebagai pengguna B terhadap data pengguna A:
1. `select` menghasilkan 0 baris
2. `update` dan `delete` tidak mengubah apa pun. Cek ulang datanya sebagai A
3. `insert` dengan `user_id` A ditolak
4. `insert` milik B yang menunjuk ke induk milik A ditolak
5. `anon` tidak bisa membaca

Tambahkan satu tes yang gagal jika ada tabel di skema `public` tanpa RLS.

## Jalankan

```bash
pnpm supabase db reset && pnpm supabase test db
pnpm supabase gen types typescript --local > packages/api/src/database.types.ts
```
