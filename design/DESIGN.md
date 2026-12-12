# Desain Tampak

Folder ini adalah ekspor dari canvas desain "Tampak, Excel jadi dashboard".

Canvas aslinya (bisa dibuka di browser, bisa diklik di mode Play):
https://claude.ai/artifact/JE7Fu3vA1TXkT6uwuDas9h

## Isi folder

| File | Fungsi |
|---|---|
| `screens/*.dc.html` | Sumber setiap layar. HTML dengan style inline, data contoh ada di blok `<script>` paling bawah |
| `tokens.json` | Token warna (tema Terang dan Malam), huruf, jarak, sudut, bayangan |
| `tailwind.tokens.ts` | Token tema Terang dalam bentuk tema Tailwind |

### Penting: file `.dc.html` bukan halaman siap buka
File layar memakai format komponen canvas: ada `{{nama}}` untuk data, `<sc-for>` untuk perulangan, dan `<sc-if>` untuk kondisi. Kalau dibuka langsung di browser, bagian itu tidak terisi. Pakai file ini sebagai **acuan kode** (ukuran, warna, jarak, teks, struktur HTML). Untuk melihat tampilannya, buka canvas di link di atas.

Tips untuk implementasi dengan AI di laptop: beri satu file layar + `tailwind.tokens.ts`, lalu minta "buat komponen React + Tailwind yang sama persis dengan layar ini, memakai komponen di packages/ui".

## Daftar layar

| File | Layar | Rute | Fase |
|---|---|---|---|
| `00-landing-page` | Landing page | Situs GitHub Pages | MVP |
| `01-mulai` | Mulai pertama kali | `/mulai` | MVP |
| `02-upload` | Upload file | `/upload` | MVP |
| `03-cek-data-template` | Cek data, tab Pakai template | `/upload/:id/cek?tab=template` | MVP |
| `04-cek-data-struktur-sendiri` | Cek data, tab Struktur sendiri | `/upload/:id/cek?tab=struktur` | MVP |
| `05-rapikan-tabel` | Rapikan tabel | `/upload/:id/rapikan/:sheet` | Fase 2 |
| `06-dashboard` | Dashboard laporan | `/d/:id` | MVP |
| `07-model-data-banyak-sheet` | Hubungan antar sheet | `/upload/:id/model` | Fase 3 |
| `08-dashboard-banyak-sheet` | Dashboard banyak halaman dan grafik | `/d/:id/:page` | Fase 3 |
| `09-galeri-template` | Galeri template | `/template` | MVP |
| `10-pengaturan-ai` | Pengaturan AI (API key) | `/pengaturan/ai` | MVP |
| `11-pengaturan-template` | Pengaturan template | `/pengaturan/template` | Fase 2 |
| `12-tentang` | Tentang, bantuan, cadangan data | `/pengaturan/tentang` | MVP |

## Fondasi visual

- **Latar halaman:** krem `surface-100` (#fbf6ee). Kartu putih `surface-000` dengan garis `line` (#e4d8c4)
- **Warna identitas:** malam `night` (#16313a) untuk tombol utama dan blok penting. Amber `amber` (#e8a33d) hanya untuk satu sorotan per layar (nomor langkah, tombol di atas latar malam)
- **Data:** teal `teal` (#2a6f69) untuk seri grafik utama, amber untuk satu nilai sorotan
- **Huruf:** Fraunces 600 untuk judul besar, Plus Jakarta Sans untuk semua teks lain, JetBrains Mono untuk angka di tabel, nama file, dan API key
- **Bentuk:** tombol, badge, dan tab berbentuk pil. Kartu sudut 16 px, input sudut 10 px
- **Ikon:** garis 24 px, tebal 1,75, ujung bulat (cocok dengan set Lucide)
- **Ukuran sentuh:** minimal 44 px

## Pola komponen yang berulang

| Pola | Dipakai di |
|---|---|
| Stepper 3 langkah (Upload, Cek data, Dashboard) | Cek data template, Struktur sendiri |
| Tab pil di latar `surface-200` | Cek data (Pakai template, Struktur sendiri) |
| Tabel dengan judul kolom huruf kapital kecil | Struktur sendiri, Pencocokan kolom |
| Badge peran kolom (ikon di kotak 36 px berwarna) | Struktur sendiri |
| Status pil dengan titik warna | Pengaturan AI, Pencocokan kolom |
| Kartu gelap `night` untuk ajakan AI | Cek data, Struktur sendiri, Rapikan tabel |
| Bilah aksi lengket di bawah | Cek data, Struktur sendiri |
| Layout pengaturan dengan menu samping | Pengaturan AI, Template, Tentang |
| Kartu grafik dengan judul, sumber data, tombol ubah | Dashboard banyak sheet |

## Aturan teks UI

- Bahasa Indonesia, sapaan "kamu"
- Profesional tapi mudah dipahami, singkat
- **Tanpa tanda hubung "-"** di teks tampilan. Tulis "rata rata", "e wallet", "satu per satu". Tanda hubung hanya boleh di kode, alamat, dan API key
- Tanpa tanda seru, tanpa kata superlatif
- Tombol diawali kata kerja: "Upload file Excel", "Konfirmasi dan buat dashboard"
- Angka format Indonesia: 12.480, 94,5%, Rp 1.500.000
- Pesan galat menjelaskan apa yang harus dilakukan: "Format key belum dikenali. Pilih penyedia secara manual."

## Placeholder yang harus diisi

- `[LISENSI]`: setelah lisensi diputuskan
- `[USERNAME]`: akun atau organisasi GitHub
- `[VERSI]`: diisi otomatis dari `package.json`
