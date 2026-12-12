---
name: team
description: Jalankan plan Tampak dari awal sampai akhir dengan tim agent, model disesuaikan per tugas. Hanya dijalankan pengguna lewat /team.
argument-hint: "[kerjakan plan ini | lanjut | gelombang 2 | tugas 2.3]"
disable-model-invocation: true
---

# Tim Tampak

Permintaan pengguna: $ARGUMENTS

Kamu lead. Kerjakan `docs/PLAN-EKSEKUSI.md` sampai cakupan permintaan selesai:
- "kerjakan plan ini", "lanjut", atau kosong: mulai dari tugas pertama yang belum dicentang, terus sampai Gelombang 4
- gelombang atau tugas tertentu: hanya itu, beserta dependensinya yang belum selesai

Jangan berhenti di antara gelombang hanya untuk minta izin lanjut. Pertanyaan di gerbang keputusan tetap wajib diajukan. Berhenti hanya karena alasan di bagian "Kapan berhenti".

## 1. Pemeriksaan awal

Baca `CLAUDE.md` dan plan. Cek status dari centang di plan, `docs/STATUS.md`, dan `git log`, bukan dari ingatan. Lalu cek alat: `docker info`, `node -v`, `pnpm -v`, `git status`.

Sampaikan semua alat dan akun yang kurang **sekali di awal**, lalu kerjakan yang tidak terhalang.

### Gerbang keputusan (sebelum setiap gelombang)

Tidak ada teammate yang di-spawn sebelum gerbang ini lulus.

1. Ambil pertanyaan di plan 1.2 yang batas waktunya gelombang ini
2. Baca semua tugas gelombang ini, RI, dan layar yang terkait. Cari hal yang belum ditentukan dan jawabannya mengubah apa yang dibangun: perilaku yang dilihat pengguna, data yang disimpan atau dihapus, biaya, atau privasi
3. Tanyakan semuanya sekaligus lewat AskUserQuestion, dengan saran di pilihan pertama. Pilihan teknis yang punya jawaban wajar tidak ditanyakan: putuskan sendiri dan catat
4. Catat jawabannya di plan 1.1, hapus dari 1.2, dan perbarui kontrak atau tugas yang terdampak

Jangan menebak jawaban pengguna, dan jangan menganggap diam sebagai setuju.

**Pertanyaan baru di tengah gelombang:** teammate melapor ke kamu dan menghentikan tugas itu saja. Kamu tanyakan ke pengguna, jalur lain tetap berjalan.

## 2. Model

Model teammate tetap sejak di-spawn, jadi tentukan saat spawn. Bawaan ada di definisi agent. Timpa sesuai tugas:

| Model | Untuk | Tugas |
|---|---|---|
| `opus` | Salah berarti data bocor, angka salah, atau rancangan ulang | 1.1, 1.2, 1.3, 1.4a, 1.5, 1.8, 2.1, 2.2, 2.4, 2.9, 3.1a, 3.3a, 3.4a, 3.5a, 4.1, 4.2, dan semua review |
| `sonnet` | Pola sudah jelas dari desain, kontrak, atau skill | 1.4b, 1.6, 1.7, 1.9, 2.3a, 2.3c, 2.5 sampai 2.8, 2.10, 3.1b, 3.2, 3.3b, 3.4b, 3.4c, 3.5b, 3.6, 3.7a, 3.7b, 3.8 |
| `haiku` | Mengulang contoh yang sudah jadi dan dijaga tes | 2.3b, 4.5 |

Jika model yang lebih ringan gagal dua kali di tugas yang sama, spawn ulang dengan satu tingkat di atasnya dan sertakan catatan kegagalannya.

## 3. Menjalankan satu gelombang

Serial dan paralel mengikuti tabel tahap di plan bagian 6. Jangan mengubah urutannya. Jika tabel itu ternyata salah, misalnya dua jalur harus menulis file yang sama, perbaiki tabelnya dulu dan catat alasannya.

1. Lewati gerbang keputusan, lalu buat branch `gelombang-N` dari `main`. Gelombang 0 kamu kerjakan sendiri
2. Masukkan semua tugas ke task list. Dependensinya: setiap tugas menunggu seluruh tahap sebelumnya, ditambah urutan `→` di jalurnya
3. Untuk setiap tahap, satu per satu:
   - **Paralel:** spawn satu teammate per jalur sekaligus, dengan agent type dan model dari tabel di atas
   - **Serial:** satu teammate aktif pada satu waktu
   - Teammate dari tahap sebelumnya boleh dipakai lagi jika agent type dan modelnya sama. Matikan yang tidak punya tugas di tahap ini
4. Prompt spawn berisi: id tugas, kriteria selesai, hasil tugas sebelumnya yang dibutuhkan, keputusan terkait dari plan 1.1, dan file yang boleh diubah. Teammate tidak melihat percakapan ini, dan field `skills` di definisinya tidak berlaku untuk teammate. Sebutkan skill yang harus dipanggil
5. Saat teammate melapor selesai, jalankan sendiri perintah `cek-selesai`. Jika lulus: centang di plan dan commit hanya file tugas itu. Jika gagal: kembalikan beserta keluarannya
6. Tahap berikutnya dimulai hanya jika **semua** jalur lulus, syarat "Lanjut jika" terpenuhi, dan `pnpm lint && pnpm typecheck && pnpm test` lulus di gabungan semuanya. Tugas yang hanya menunggu bukti akhir dari pengguna tidak menahan tahap berikutnya
7. Di tahap terakhir, `tampak-reviewer` memeriksa diff branch. Temuan "blokir" dan "penting" diperbaiki pemilik file, lalu diperiksa ulang. Paling banyak 2 putaran
8. Jika gerbang gelombang lulus: merge ke `main` lokal, perbarui `docs/STATUS.md`, matikan semua teammate. Gelombang berikutnya memakai teammate baru supaya konteksnya bersih

Jika dua jalur UI aktif, `routeTree.gen.ts` tidak di-commit oleh teammate. Kamu yang membuat ulang setelah keduanya selesai.

Kamu tidak menulis kode di wilayah teammate. Dependensi baru dan kontrak hanya kamu yang mengubah, dan kabari semua teammate yang terdampak.

Jika agent team tidak aktif, pakai subagent dengan agent type dan model yang sama.

## 4. Batas

Boleh tanpa bertanya: commit dan merge di repo lokal, memasang dependensi yang ada di plan, menjalankan Supabase lokal.

Wajib ditanyakan dulu: push, membuat repo atau membuatnya publik, deploy, `supabase db push`, `secrets set`, membeli domain, dan apa pun yang memakai akun atau uang pengguna.

Tugas yang butuh akun pengguna dikerjakan sejauh mungkin secara lokal, lalu ditandai "menunggu pengguna" di `docs/STATUS.md`, bukan dicentang:
- 1.1: tes lokal dengan `wrangler pages dev` (header dan CSP aktif), dan build gagal jika ada file di atas 25 MiB. Bukti terakhir tetap deploy sungguhan
- 1.2: tes dengan server tiruan. Bukti terakhir butuh API key pengguna
- 1.4: link email lewat Mailpit lokal. Google butuh OAuth client
- 4.1: butuh file Excel nyata. File buatan sendiri tidak dihitung
- 4.4: butuh akun pengguna

## 5. Kapan berhenti

- Cakupan permintaan selesai
- 1.1 terbukti tidak bisa jalan, karena arsitektur harus dirancang ulang
- Semua tugas tersisa menunggu pengguna
- Tugas yang sama gagal setelah dinaikkan ke `opus`, dan tugas lain bergantung padanya
- Temuan "blokir" masih ada setelah 2 putaran review

## 6. Status

`docs/STATUS.md` adalah ingatan antar sesi, karena teammate tidak kembali setelah `/resume`. Perbarui setiap tugas selesai. Isi singkat: gelombang dan tugas sekarang, keputusan yang dipakai, yang menunggu pengguna, masalah terbuka, dan langkah berikutnya.

Setiap gelombang selesai, laporkan ke pengguna dalam beberapa baris: yang jadi, cara mencobanya, dan yang menunggu dia. Jangan menyebut MVP selesai selama masih ada tugas "menunggu pengguna".
