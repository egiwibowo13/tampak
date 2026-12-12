---
name: layar-ke-react
description: Ubah layar design/screens/*.dc.html menjadi komponen React dan Tailwind di Tampak. Pakai saat membuat atau memperbaiki layar, komponen packages/ui, token, atau tema.
---

# Layar desain ke React

## Membaca file `.dc.html`

Ini format canvas, bukan HTML siap pakai.

| Di file | Artinya di React |
|---|---|
| `{{nama}}` | props atau data |
| `<sc-for list as>` | `.map()` |
| `<sc-if value>` | render bersyarat |
| `renderVals()` di `<script>` | data contoh, sekaligus daftar keadaan visual (warna status, ikon peran). Pindahkan keadaannya, jangan datanya |
| `support.js`, Google Fonts | buang |

Komponen bersama ada di `packages/ui` (daftarnya di RI 13.2). Layar ada di `apps/web`.

## Token

Nilai hex di desain selalu menjadi token, tidak pernah ditulis sebagai `bg-[#...]`. Sumbernya `design/tokens.json`.

- Tailwind v4: definisikan di `@theme` dalam CSS `packages/ui`. `design/tailwind.tokens.ts` hanya bacaan
- **Jangan salin blok `spacing`.** Blok itu mengubah `h-9` menjadi 96 px dan merusak komponen shadcn. Pakai skala bawaan: 24 px = `6`, 32 px = `8`, 48 px = `12`, 64 px = `16`, 96 px = `24`
- Hex di luar token: `#6e3f07` adalah hover tautan. Cocokkan yang lain ke token terdekat. Jika tidak ada yang cocok, tanya lead
- Amber hanya untuk satu sorotan per layar dan bukan warna teks di latar terang. Untuk teks pakai `amber-text`
- MVP hanya tema Terang, tapi semua warna lewat token supaya tema Malam tinggal mengganti nilai

## Desain yang tidak boleh diikuti

Desain dibuat saat Tampak masih aplikasi desktop. Cek `docs/PLAN-EKSEKUSI.md`:
- Bagian 2.3: teks privasi yang sudah salah beserta gantinya
- Bagian 4: elemen yang disembunyikan di MVP

## Yang tidak digambar tapi wajib ada

- Keadaan memuat, kosong, dan galat
- Fokus keyboard terlihat, label pada setiap input, target sentuh 44 px
- Status tidak hanya lewat warna. Desain sudah memberi ikon atau teks, pertahankan
- Tabel lebar menggulir di dalam wadahnya, halaman tidak ikut bergeser di 375 px
- Grafik punya ringkasan teks untuk pembaca layar

## Selesai jika

Tangkapan layar pada lebar 1440 dan 375 px sudah dibandingkan dengan file desain, dan setiap perbedaan memang disengaja.
