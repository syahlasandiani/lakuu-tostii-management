---
name: Lakuu & Tostii — Manajemen Stok
description: Buku gudang kafe yang rapi, tenang, dan dapat dipercaya.
colors:
  maroon-tinta: "#5d010c"
  maroon-tinta-hover: "#7a1622"
  krem-kertas: "#fefcef"
  krem-tua: "#f3edd3"
  latte: "#f3ebe1"
  latte-tua: "#5a3a22"
  tinta: "#1f1f1f"
  tinta-samar: "#666664"
  meja-abu: "#f5f5f4"
  kertas-putih: "#ffffff"
  garis: "#e8e8e6"
  garis-isian: "#e0e0de"
  hijau-sudah: "oklch(0.508 0.118 165.612)"
  hijau-sudah-lembut: "oklch(0.979 0.021 166.113)"
  kuning-cek: "oklch(0.473 0.137 46.201)"
  kuning-cek-lembut: "oklch(0.987 0.022 95.277)"
  kuning-cek-titik: "oklch(0.769 0.188 70.08)"
  merah-batas: "oklch(0.505 0.213 27.518)"
  merah-batas-lembut: "oklch(0.971 0.013 17.38)"
typography:
  display:
    fontFamily: "Inter, sans-serif"
    fontSize: "2.0625rem"
    fontWeight: 600
    lineHeight: 1.272
    letterSpacing: "-0.022em"
  headline:
    fontFamily: "Inter, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 600
    lineHeight: 1.272
    letterSpacing: "-0.022em"
  title:
    fontFamily: "Inter, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Inter, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.618
  label:
    fontFamily: "Inter, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.385
rounded:
  sm: "4.8px"
  md: "6.4px"
  lg: "8px"
  xl: "11.2px"
  full: "9999px"
spacing:
  fib-1: "8px"
  fib-2: "13px"
  fib-3: "21px"
  fib-4: "34px"
  fib-5: "55px"
components:
  button-primary:
    backgroundColor: "{colors.maroon-tinta}"
    textColor: "{colors.krem-kertas}"
    rounded: "{rounded.lg}"
    height: "44px"
    padding: "0 13px"
  button-primary-hover:
    backgroundColor: "{colors.maroon-tinta-hover}"
    textColor: "{colors.krem-kertas}"
  button-outline:
    backgroundColor: "{colors.kertas-putih}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.lg}"
    height: "44px"
    padding: "0 13px"
  button-outline-hover:
    backgroundColor: "{colors.meja-abu}"
  button-destructive:
    backgroundColor: "{colors.merah-batas-lembut}"
    textColor: "{colors.merah-batas}"
    rounded: "{rounded.lg}"
    height: "44px"
  pill-tab-active:
    backgroundColor: "{colors.maroon-tinta}"
    textColor: "{colors.krem-kertas}"
    rounded: "{rounded.lg}"
    height: "44px"
    padding: "0 13px"
  pill-tab:
    backgroundColor: "{colors.kertas-putih}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.lg}"
    height: "44px"
    padding: "0 13px"
  input:
    backgroundColor: "{colors.kertas-putih}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.lg}"
    height: "44px"
    padding: "0 13px"
  card:
    backgroundColor: "{colors.kertas-putih}"
    rounded: "{rounded.xl}"
    padding: "21px"
  table-head:
    backgroundColor: "{colors.latte}"
    textColor: "{colors.latte-tua}"
    typography: "{typography.label}"
    height: "55px"
    padding: "0 13px"
  status-pill-done:
    backgroundColor: "{colors.hijau-sudah-lembut}"
    textColor: "{colors.hijau-sudah}"
    rounded: "{rounded.full}"
    height: "28px"
    padding: "0 13px"
  status-pill-pending:
    backgroundColor: "{colors.kuning-cek-lembut}"
    textColor: "{colors.kuning-cek}"
    rounded: "{rounded.full}"
    height: "28px"
    padding: "0 13px"
  status-pill-late:
    backgroundColor: "{colors.merah-batas-lembut}"
    textColor: "{colors.merah-batas}"
    rounded: "{rounded.full}"
    height: "28px"
    padding: "0 13px"
  sidebar:
    backgroundColor: "{colors.maroon-tinta}"
    textColor: "{colors.kertas-putih}"
    width: "272px"
  sidebar-item-active:
    backgroundColor: "{colors.kertas-putih}"
    textColor: "{colors.maroon-tinta}"
    rounded: "{rounded.lg}"
    height: "40px"
---

# Design System: Lakuu & Tostii — Manajemen Stok

## Overview

**Creative North Star: "Buku Gudang Kafe"**

Sistem ini dirancang seperti buku catatan gudang milik sebuah kafe yang dirawat dengan baik:
kertas putih di atas meja abu muda, tinta maroon untuk hal yang penting, dan tabel yang tertib dari
halaman ke halaman. Setiap angka stok berasal dari satu buku mutasi, jadi tampilannya pun harus
terasa seperti satu buku: rapi, tenang, dan dapat dipercaya. Tidak ada yang berteriak; warna baru
muncul ketika ada yang perlu dicek.

Kepadatan informasinya tinggi (tabel stok, rekap harian, pembelian), tetapi tetap lega karena jarak
mengikuti deret Fibonacci dan ukuran huruf mengikuti golden ratio. Nuansa kopi hadir lewat maroon,
latte, dan krem, tidak lewat ilustrasi. Hiasan bergerak hanya ada di panel login; setelah masuk,
semuanya datar dan bersahaja.

Sistem dipakai dari laptop (mulai lebar 1280 px) oleh pemilik dan admin outlet; tidak ada tampilan
khusus HP.

**Key Characteristics:**
- Kertas putih berbingkai tipis di atas meja abu muda; tanpa bayangan pada kartu.
- Maroon untuk aksi dan penanda aktif; latte untuk penanda lembut seperti kepala tabel.
- Satu huruf untuk semuanya: Inter.
- Tangga huruf golden ratio dan jarak Fibonacci.
- Warna status (hijau, kuning, merah) selalu disertai teks, tidak pernah warna saja.

## Colors

Palet hangat bersumber dari kopi: satu tinta maroon, dua nada krem-latte, abu netral yang sedikit
hangat, dan tiga warna status.

### Primary
- **Maroon Tinta** (`maroon-tinta`): warna aksi dan penanda aktif. Tombol simpan, tab pilihan yang
  aktif, garis bawah tab, cincin fokus, dan latar sidebar. Saat disorot berubah ke Maroon Tinta
  Hover (`maroon-tinta-hover`).

### Secondary
- **Latte** (`latte`) dengan teks **Latte Tua** (`latte-tua`): penanda lembut. Baris kepala tabel,
  latar ikon barang, dan kotak informasi. Membedakan struktur dari isi tanpa memakai maroon.
- **Krem Kertas** (`krem-kertas`) dan **Krem Tua** (`krem-tua`): teks di atas maroon, latar sorotan
  lembut, dan cincin pemisah di atas latar krem.

### Tertiary
Warna status, dipakai hanya untuk arti, bukan hiasan. Setiap warna teks lolos kontras 4,5:1 di atas
putih maupun latar lembutnya sendiri.
- **Hijau Sudah** (`hijau-sudah`, latar `hijau-sudah-lembut`): sudah diterima, sudah selesai, aman.
- **Kuning Cek** (`kuning-cek`, latar `kuning-cek-lembut`): perlu dicek, stok rendah, belum diisi.
  **Kuning Cek Titik** (`kuning-cek-titik`) hanya untuk titik dan ikon kecil, tidak untuk teks.
- **Merah Batas** (`merah-batas`, latar `merah-batas-lembut`): lewat batas waktu, habis, galat, dan
  tombol hapus. Satu nada merah untuk semua arti "berhenti".

### Neutral
- **Tinta** (`tinta`): teks utama.
- **Tinta Samar** (`tinta-samar`): label, keterangan, angka pendukung (kontras sekitar 5,7:1).
- **Meja Abu** (`meja-abu`): latar aplikasi di belakang kartu, latar sorot baris, status libur.
- **Kertas Putih** (`kertas-putih`): kartu, isian, dialog.
- **Garis** (`garis`) dan **Garis Isian** (`garis-isian`): bingkai kartu, pemisah baris, bingkai
  kolom isian.

### Named Rules
**The One Ink Rule.** Maroon adalah satu-satunya warna aksi. Jika sesuatu bisa ditekan dan
penting, ia maroon; jika tidak, ia bukan maroon.

**The Meaning-Only Status Rule.** Hijau, kuning, dan merah hanya muncul untuk status yang nyata, dan
selalu bersama teksnya ("Diterima", "Stok rendah", "Lewat batas"). Warna status ditulis lewat token,
tidak pernah dengan warna Tailwind mentah.

## Typography

**Display Font:** Inter (dengan sans-serif)
**Body Font:** Inter (dengan sans-serif)
**Label/Mono Font:** Inter; kolom isian, tombol, dan kode juga memakai Inter.

**Character:** satu huruf yang netral dan sangat terbaca, sehingga perhatian jatuh ke angka dan nama
barang. Hierarki dibangun dari ukuran dan tebal, bukan dari ganti huruf.

### Hierarchy
- **Display** (600, 33 px, 1,272): total nilai stok di halaman Stok. Satu-satunya angka sebesar
  ini; jangan dipakai untuk judul.
- **Headline** (600, 26 px, 1,272): judul halaman (sama dengan nama menu) dan angka utama di kartu
  ringkasan.
- **Title** (600, 20 px, 1,4): judul kartu dan bagian di dalam halaman.
- **Body** (400–500, 16 px, 1,618): isi tabel, isian, tombol, dan teks biasa.
- **Label** (500–600, 13 px, 1,385): kepala tabel, keterangan di bawah isian, label status, label
  grup menu (huruf kapital dengan jarak huruf sedikit renggang).

Tangganya mengikuti golden ratio (langkah akar 1,618): 13, 16, 20, 26, 33 px.

### Named Rules
**The Plain Inter Rule.** Inter dipakai apa adanya: tanpa `tabular-nums` dan tanpa `tracking-tight`.
Hanya judul yang dirapatkan sedikit (h1 −0,022em, h2/h3 −0,012em).

**The No Subtitle Rule.** Judul halaman berdiri sendiri, tanpa kalimat penjelasan di bawahnya.

## Layout

Kerangka dua kolom: sidebar maroon di kiri selebar 272 px (bisa dikecilkan menjadi 66 px, hanya
ikon) dan area isi di kanan dengan latar Meja Abu.

- **Jarak tepi isi** minimal 34 px; di layar lebar membesar sehingga isi paling lebar 1424 px
  (89rem) dan berada di tengah. Bilah simpan di bawah form memakai jarak yang sama sehingga tetap
  menempel dari tepi ke tepi.
- **Jarak** memakai deret Fibonacci: 8, 13, 21, 34, 55 px. Jarak antarbagian halaman 21 px.
- **Pembagian ruang** mengikuti 38,2 : 61,8. Contohnya, tombol di baris judul paling lebar 61,8%
  supaya judul selalu kebagian setidaknya 38,2%.
- **Tabel** memenuhi lebar kartu. Kolom teks rata kiri dan angka rata kanan. Baris setinggi 55 px.
  Tabel panjang dibagi per halaman dengan pilihan 10, 25, atau 50 baris.
- **Halaman satu alur** dijadikan tab di bawah judul (misalnya Stok, Rekap Stok, Pengiriman), bukan
  submenu.
- **Ukuran layar:** laptop saja, mulai 1280 px.

## Elevation & Depth

Datar secara bawaan. Kedalaman dibangun dari lapisan nada (kartu putih di atas meja abu, kepala
tabel latte) dan garis tepi tipis, bukan dari bayangan. Bayangan hanya untuk benda yang benar-benar
melayang di atas halaman.

### Shadow Vocabulary
- **Keping aktif** (`box-shadow: 0 3px 8px rgb(0 0 0 / 0.12), 0 1px 1px rgb(0 0 0 / 0.04)`): keping
  terpilih pada kontrol bersegmen.
- **Melayang** (bayangan besar dengan cincin 1 px `tinta` 10%): dialog, menu tarik-turun, dan daftar
  pilihan.

### Named Rules
**The Flat Paper Rule.** Kartu tidak pernah berbayang. Jika butuh pemisah, pakai garis tepi 1 px.

## Shapes

Sudut membulat sedang dan konsisten. Dasar radius 8 px dipakai untuk tombol, isian, tab, dan baris
menu. Kartu sedikit lebih membulat (11,2 px). Label status dan lencana angka berbentuk lonjong
penuh. Kepala tabel membulat hanya di ujung kiri dan kanan, seperti satu pita.

## Components

### Buttons
Tegas tapi tenang: satu tombol maroon per bagian, sisanya berbingkai.
- **Shape:** sudut 8 px, tinggi 44 px untuk aksi di halaman.
- **Primary:** latar Maroon Tinta, teks Krem Kertas, berubah ke Maroon Tinta Hover saat disorot.
- **Outline:** latar putih, bingkai Garis, latar Meja Abu saat disorot.
- **Destructive:** latar Merah Batas Lembut dengan teks Merah Batas; untuk tombol teks (Hapus,
  Batalkan) cukup teks Merah Batas.
- **Hover / Focus:** transisi warna 150 ms ease-out; cincin fokus maroon 50%; mengecil ke 97% saat
  ditekan.
- **Loading:** ikon putar baru muncul setelah 200 ms dengan teks "Menyimpan...", lalu centang
  "Tersimpan" yang muncul sekali.

### Chips
- **Label status:** lonjong setinggi 28 px dengan titik 6 px dan teks 13 px. Lima nada: sudah
  (hijau), perlu dicek (kuning), lewat batas (merah), libur (abu dengan teks gelap), belum waktunya
  (abu dengan teks samar).
- **Tab pilihan** (gudang, filter): kotak 44 px berbingkai putih; yang aktif penuh maroon dengan
  teks krem.
- **Kontrol bersegmen:** wadah abu dengan keping putih berbayang halus yang bergeser ke pilihan
  aktif.

### Cards / Containers
- **Corner Style:** 11,2 px.
- **Background:** Kertas Putih di atas Meja Abu.
- **Shadow Strategy:** tanpa bayangan (lihat The Flat Paper Rule).
- **Border:** 1 px Garis. Kartu yang bisa diklik menggelapkan bingkainya saat disorot.
- **Internal Padding:** 21 px; judul kartu memakai Title.

### Inputs / Fields
- **Style:** latar putih, bingkai 1 px Garis Isian, sudut 8 px, tinggi 44 px. Label 16 px di atas
  isian, keterangan 13 px samar di bawahnya.
- **Focus:** bingkai maroon dengan cincin maroon 50%. Kursor ketik dan blok teks memakai maroon.
- **Error / Disabled:** bingkai dan cincin Merah Batas, pesan galat 13 px merah di bawah isian.
  Galat form tampil sebagai kotak Merah Batas Lembut yang diumumkan ke pembaca layar. Isian nonaktif
  memudar 50%.

### Navigation
- **Sidebar:** latar Maroon Tinta, teks putih 75%. Menu aktif berupa kartu putih bertulisan maroon
  yang bergeser halus ke menu yang dipilih. Label grup 13 px huruf kapital, putih 55%. Profil
  pengguna di pojok kiri bawah.
- **Tab halaman:** teks 16 px dengan garis bawah maroon 2 px pada tab aktif.
- **Pagination:** ringkasan "Menampilkan x–y dari z" di kiri, nomor halaman di tengah, jumlah baris
  per halaman di kanan.

### Tabel Stok (signature component)
Kepala tabel berupa pita Latte dengan teks Latte Tua 13 px tebal. Baris setinggi 55 px dipisah garis
tipis, dan ikon barang berada dalam bulatan latte. Komponen ini paling sering dilihat, jadi
inilah wajah "buku gudang".

## Do's and Don'ts

### Do:
- **Do** memakai token warna (`primary`, `success`, `warning`, `destructive`, `latte`, `surface`)
  untuk setiap warna; tambahkan token baru di `globals.css` bila butuh warna baru.
- **Do** menyertakan teks pada setiap warna status.
- **Do** memakai jarak Fibonacci (8, 13, 21, 34, 55 px) dan tangga huruf 13/16/20/26/33 px.
- **Do** membuat kontrol utama setinggi 44 px dan baris tabel setinggi 55 px.
- **Do** membuat gerak singkat (150–300 ms, ease-out) dan hanya saat sesuatu muncul atau disentuh;
  perpindahan halaman tidak beranimasi.

### Don't:
- **Don't** memakai huruf selain Inter, `tabular-nums`, atau `tracking-tight`.
- **Don't** memberi bayangan pada kartu.
- **Don't** menulis warna Tailwind mentah (`emerald-`, `amber-`, `red-`, `zinc-`) di komponen
  aplikasi. Pengecualian: surat jalan cetak yang hitam-putih.
- **Don't** menaruh kalimat penjelasan di bawah judul halaman atau contoh isian di kolom.
- **Don't** membuat tampilan khusus HP.
- **Don't** menambah hiasan bergerak di dalam aplikasi; hiasan hanya di panel login.
