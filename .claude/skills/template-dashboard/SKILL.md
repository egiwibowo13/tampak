---
name: template-dashboard
description: Membuat atau mengubah template dashboard Tampak beserta contoh file, sinonim, dan tesnya. Pakai untuk tugas apa pun di packages/templates.
argument-hint: "[nama template]"
---

# Template dashboard

Daftar dan prioritas: RI bagian 9. Bentuk `ukuran` dan `filter` mengikuti `docs/PLAN-EKSEKUSI.md` bagian 3, **bukan** contoh lama di RI 8.1.

## Hasil per template

```
packages/templates/<bidang>/<id>.json
packages/templates/contoh/<id>.xlsx          rapi, 500 sampai 2.000 baris
fixtures/<id>-berantakan.xlsx                judul bertumpuk, subtotal, baris kosong
fixtures/<id>-berantakan.harapan.json
```

Contoh file dibuat oleh script dengan seed tetap, supaya bisa dibuat ulang dengan hasil yang sama.

## Aturan

- Kolom `wajib` hanya yang tanpanya dashboard tidak berguna. Terlalu banyak kolom wajib membuat template jarang cocok
- Widget boleh memakai kolom opsional. Jika kolom itu tidak terpetakan, widget dilewati atau diganti `cadangan`. Dengan hanya kolom wajib, dashboard minimal berisi 1 KPI, 1 grafik, dan 1 tabel
- Susunan: 2 sampai 4 KPI, 2 sampai 3 grafik, lalu tabel
- Jenis widget MVP: `kpi`, `garis`, `area`, `batang`, `batang_mendatar`, `donut`, `peringkat`, `tabel`. Heatmap dan waterfall belum ada
- Donut paling banyak 5 irisan, sisanya "Lainnya"
- Kolom status wajib punya `nilai_dikenal`, misalnya `"hadir": ["hadir", "h", "masuk", "v"]`
- `id` tidak pernah diganti. Perubahan struktur menaikkan `versi`
- Teks mengikuti skill `teks-ui`

## Sinonim

- Kamus bersama di `sinonim.json`. Bobot 60 untuk yang jelas ("tgl"), 40 untuk yang ambigu ("nilai", "jumlah", "total")
- Jika sebuah kata punya arti berbeda di template ini, timpa di file template, jangan ubah kamus bersama

## Data contoh

Data rekaan, tapi masuk akal: ada pola akhir pekan, tren, dan barang yang jauh lebih laris. Rentang minimal 2 bulan supaya perbandingan periode terisi. Nama orang dan usaha karangan.

## Selesai jika

- Lolos skema Zod
- File contoh dan file berantakan sama sama menyarankan template ini di urutan pertama, diuji bersama **semua** template lain
- KPI sama dengan angka yang dihitung oleh script pembuat data
- Dashboard tetap tampil hanya dengan kolom wajib
