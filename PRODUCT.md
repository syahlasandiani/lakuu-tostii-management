# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Admin outlet (pengguna utama).** Karyawan gerai Tostii atau Lakuu, satu akun per karyawan,
  memakai laptop. Tugasnya: memeriksa dan menerima kiriman dari Gudang Pusat (Kiriman Masuk),
  mengirim Rekap Stok sisa barang setiap malam saat gerai tutup, menandai hari libur, dan meminta
  barang ke Pusat (Permintaan Stok). Bila kebutuhan kedua peran bertabrakan, pengalaman admin
  outlet yang didahulukan.
- **Super Admin.** Pemilik usaha (Fasya dan Ninuk), memakai laptop. Mengelola data barang
  dan akun, mencatat pembelian dengan foto nota, mengirim barang dari Pusat ke outlet, menyetujui
  atau menolak permintaan outlet, mengoreksi rekap stok, dan mengawasi stok semua lokasi.

## Product Purpose

Mencatat stok bahan di tiga gudang (Gudang Pusat, gerai Tostii, gerai Lakuu) sebagai pengganti
formulir rekap kertas dan spreadsheet. Masalah yang diselesaikan (dari wawancara pemilik): pemakaian
bahan per gerai tidak diketahui, kiriman tercatat dua kali di pusat dan gerai, nama dan satuan
barang tidak seragam, pembelian yang telat dicatat merusak rekap hari sebelumnya, barang diantar
tanpa dokumen pengantar, dan tidak ada riwayat siapa yang mengubah data.

Berhasil bila keduanya tercapai: lulus sidang dan UAT Tugas Akhir, **dan** benar-benar dipakai
client sehari-hari setelahnya dengan data asli (go-live).

## Positioning

Aplikasi internal yang dibuat khusus untuk alur Lakuu dan Tostii, bukan sistem inventori umum.
Satu buku mutasi menjadi satu-satunya sumber angka stok; setiap barang yang masuk outlet harus
diperiksa dan dikonfirmasi penerimanya; setiap perubahan tercatat dengan pelaku dan alasannya.

## Operating Context

- Alur barang: semua bahan dibeli pemilik (uang pribadi, dengan nota), masuk ke Gudang Pusat atau
  langsung ke outlet, lalu dikirim ke gerai. Karyawan tidak membeli bahan dan tidak memindahkan
  barang antarlokasi.
- Rekap Stok diisi malam hari saat gerai tutup, satu kali per tanggal, lalu terkunci.
- Semua pengguna memakai sistem dari laptop (keputusan 6 Desember 2026); tidak ada tampilan khusus
  HP.
- Surat jalan A4 (tanpa harga) mengawal setiap kiriman; penerima menandatangani di layar.
- Dokumen acuan: `docs/Spesifikasi-Sistem-Laku-Kopi-Tosti.pdf`; keputusan yang berlaku dan
  penyimpangan yang disengaja di `docs/decisions.md`; skenario uji di `docs/skenario-pengujian.md`;
  naskah skripsi di `tugas-akhir/`.

## Capabilities and Constraints

- Dua wilayah halaman: `/super/...` untuk Super Admin dan `/outlet/...` untuk admin outlet; peran
  selalu diperiksa di server. Konvensi nama route ada di `docs/decisions.md` bagian 2.
- Admin outlet tidak pernah menerima harga, nilai rupiah, atau nominal nota (dijaga di server dan
  dengan tes otomatis).
- Tanpa pendaftaran mandiri: akun dibuat Super Admin, kata sandi sementara wajib diganti saat masuk
  pertama.
- Branch `skripsi/modul-stok` hanya memuat modul stok. Modul keuangan, absensi, dan gaji ada di
  `main` dan di luar cakupan skripsi.
- Sengaja tidak dibuat: retur outlet ke Pusat, barang rusak, impor barang dari Excel, opname
  bulanan Pusat, notifikasi tersimpan, integrasi layanan luar (foto nota disimpan di server, tanpa
  Google Drive).
- Istilah layar yang sudah baku: Rekap Stok, Koreksi Rekap, Kiriman Masuk, Pengiriman, Pembelian,
  Pemakaian, Permintaan Stok/Permintaan Outlet, Riwayat Aktivitas, Surat Jalan, status Diantar dan
  Diterima, status stok Tersedia/Stok Rendah/Habis.
- Belum diputuskan: dua bahasa (Indonesia–Inggris) dan mode gelap pernah diinginkan untuk nanti;
  sekarang seluruhnya bahasa Indonesia.

## Brand Commitments

- Nama: **Lakuu & Tostii**, ejaan Tostii dan Lakuu (keputusan pemilik), subjudul "Manajemen Stok".
- Logo di `src/app/icon.svg`, `src/app/apple-icon.png`, dan `src/components/layout/brand.tsx`;
  bahan logo di `tugas-akhir/logo/`.
- Bahasa: Indonesia formal yang umum dipakai dan tidak terdengar aneh; istilah layar ditulis dengan
  huruf kapital di awal kata. Kode, tabel, dan alamat halaman berbahasa Inggris.

## Evidence on Hand

- 128 barang asli di `prisma/data/items.ts` (barang Lakuu dari spreadsheet lama sudah berharga,
  barang Tostii dari formulir manual belum berharga).
- Rekap wawancara pemilik di `tugas-akhir/Lampiran_2_Hasil_Wawancara.md` (sebagian masih menunggu
  konfirmasi pemilik); lembar UAT di `tugas-akhir/Lampiran_7_Lembar_UAT.md`.
- Belum ada testimoni, angka hasil pemakaian, atau data transaksi asli; jangan dikarang.

## Product Principles

1. Admin outlet didahulukan: tugas malam harus cepat, jelas, dan sulit salah.
2. Angka stok harus bisa dipercaya: satu sumber (buku mutasi), tidak ada angka yang diubah diam-diam,
   setiap koreksi beralasan dan tercatat.
3. Setiap orang hanya melihat yang menjadi haknya; harga tetap di sisi Super Admin.
4. Satu jenis data, satu nama: istilah, route, dan pola halaman sama di kedua peran.
5. Rapi dan konsisten lebih penting daripada fitur tambahan; yang tidak ada di spesifikasi tidak
   dibuat.

## Accessibility & Inclusion

- Semua halaman nyaman di layar laptop mulai lebar 1280 px tanpa geser ke samping (diuji
  Playwright).
- Mengikuti WCAG 2.1 AA: kontras, fokus keyboard yang terlihat, label untuk pembaca layar.
- Tata letak rapi dan pengalaman pakai yang enak menjadi syarat, bukan tambahan.
