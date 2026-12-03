# Manajemen Stok Lakuu & Tostii

Aplikasi web untuk mengelola stok bahan di Gudang Pusat dan outlet dua usaha FNB, Lakuu dan Tostii
(satu outlet per usaha). Cakupannya: stok, pembelian, pengiriman, dan rekap stok harian. Dibuat
sebagai Tugas Akhir.

Acuan sistem: [docs/Spesifikasi-Sistem-Laku-Kopi-Tosti.pdf](docs/Spesifikasi-Sistem-Laku-Kopi-Tosti.pdf).
Perbedaan yang disengaja dengan dokumen itu dicatat di [docs/decisions.md](docs/decisions.md).

## Fitur

**Super Admin** (Fasya, Ninuk), lima menu dalam tiga kelompok. Halaman lain dibuka lewat submenu di
sidebar:

| Kelompok           | Menu              | Isi                                                                                                 |
| ------------------ | ----------------- | --------------------------------------------------------------------------------------------------- |
| Operasional Harian | Dashboard         | Perlu Tindakan, stok rendah per lokasi, rekap stok hari ini, rekap stok 7 hari terakhir             |
|                    | Stok              | Stok Barang (per lokasi, perbandingan stok H-3 sampai hari ini, atur stok awal), Koreksi Rekap,     |
|                    |                   | Pemakaian (per outlet per bulan, akhiri bulan), Pembelian (foto nota), Pengiriman (Pusat ke outlet) |
| Data Master        | Barang            | Daftar Barang (harga bertanggal, gudang terdaftar, stok minimum), Kategori                          |
|                    | Akun              | Akun admin outlet dan Super Admin                                                                   |
| Pengawasan         | Riwayat Aktivitas | Semua perubahan data                                                                                |

**Admin outlet** (setiap karyawan punya akun): Dashboard (tugas hari ini), Kiriman Masuk (memeriksa
dan menerima kiriman dari Gudang Pusat), dan Rekap Stok. Admin outlet tidak pernah menerima harga,
nilai, atau nominal nota (dijaga di server dan dengan tes otomatis).

## Teknologi

Next.js (App Router) dan TypeScript, PostgreSQL, Prisma, Tailwind CSS dan shadcn/ui,
Vitest dan Playwright untuk pengujian.

## Menjalankan di laptop

Yang perlu terpasang: Node.js 24 dan Docker Desktop.

```bash
# 1. Pasang paket
npm install

# 2. Salin pengaturan lokal (isinya sudah cocok dengan Docker)
cp .env.example .env

# 3. Nyalakan database PostgreSQL
docker compose up -d

# 4. Buat client Prisma, tabel, lalu isi gudang, barang asli, dan akun contoh
npx prisma generate
npx prisma migrate dev
npx prisma db seed

# 5. Jalankan aplikasi, lalu buka http://localhost:3000
npm run dev
```

Untuk mematikan database: `docker compose stop`. Datanya tetap tersimpan.

Setelah `git pull` yang mengubah `prisma/schema.prisma` atau menambah migrasi, jalankan lagi
`npx prisma generate` dan `npx prisma migrate dev`. Folder `src/generated` (client Prisma) tidak
masuk git.

### Akun contoh dari seed

| Peran               | Email                                | Kata sandi  |
| ------------------- | ------------------------------------ | ----------- |
| Super Admin         | fasya@example.com, ninuk@example.com | password123 |
| Admin outlet Tostii | admin.tostii@example.com             | password123 |
| Admin outlet Lakuu  | admin.lakuu@example.com              | password123 |

Akun ini hanya untuk pengembangan. Email dan kata sandi Super Admin bisa diganti lewat `.env`.

Seed juga mengisi 128 barang asli dari `prisma/data/items.ts`: barang Lakuu dari spreadsheet lama
(sudah berharga) dan barang Tostii dari form stok manual (harga belum ada). Pengujian memakai
barang contoh yang kecil (`SEED_DEMO_ITEMS=true`).

Akun baru yang dibuat dari menu Akun mendapat kata sandi sementara dari sistem
(tampil sekali setelah disimpan). Login ditolak 15 menit bila 5 kali gagal untuk email dan IP yang
sama.

### Persiapan go-live

1. Lengkapi harga dan stok minimum di **Barang**.
2. Buat akun admin outlet untuk tiap karyawan di **Akun**.
3. Isi stok awal tiap gudang lewat **Stok › Atur Stok Awal** (tombolnya hanya muncul selama masih
   ada gudang tanpa riwayat stok).

### Zona waktu

Tanggal bisnis memakai WIB (`APP_TIMEZONE`). Koneksi aplikasi ke PostgreSQL selalu memakai zona
sesi UTC (`src/server/db-config.ts`) supaya waktu kejadian tersimpan benar; jangan menambah
koneksi Prisma baru tanpa `pgConfig`.

### Database uji

`npm test` dan `npm run test:e2e` memakai database terpisah (`TEST_DATABASE_URL`), jadi data
pengembangan tidak tersentuh. Database ini dibuat otomatis saat volume Docker dibuat pertama kali.
Bila volume Docker sudah ada sebelumnya, buat sekali secara manual:

```bash
docker compose exec db psql -U postgres -c 'create database "manajemen-stok-lakuu-tostii-test"'
```

Setiap `npm run test:e2e` membuat satu usaha dan outlet uji baru (`Outlet E2E ...`) di database
uji, karena rekap stok hanya bisa dikirim sekali per outlet per hari dan satu usaha hanya punya satu
outlet.

## Perintah

| Perintah            | Gunanya                                                                    |
| ------------------- | -------------------------------------------------------------------------- |
| `npm run dev`       | Menjalankan aplikasi untuk pengembangan                                    |
| `npm run build`     | Membuat versi produksi                                                     |
| `npm run lint`      | Memeriksa kesalahan umum di kode                                           |
| `npm run typecheck` | Memeriksa tipe TypeScript                                                  |
| `npm run format`    | Merapikan penulisan kode                                                   |
| `npm test`          | Menjalankan pengujian aturan dan koneksi database (database harus menyala) |
| `npm run test:e2e`  | Menjalankan pengujian di browser, ukuran laptop dan HP                     |

Sekali saja sebelum `npm run test:e2e` pertama: `npx playwright install chromium`.

## Struktur folder

```text
src/
  app/          halaman (Next.js App Router)
  components/   komponen tampilan bersama
  config/       daftar menu dan identitas aplikasi
  features/     kode per fitur (stok, pembelian, pengiriman, barang, akun, ...)
  lib/          fungsi bantu yang dipakai browser dan server (format dan baca angka)
  server/       khusus server: koneksi database, sesi login, izin, layanan, bentuk data per peran
storage/        foto nota saat pengembangan (tidak masuk git)
prisma/         skema database, migrasi, seed, dan data barang asli (data/)
tests/
  unit/         pengujian fungsi dan aturan
  integration/  pengujian yang memakai database
  e2e/          pengujian alur di browser
docs/           catatan keputusan
```

Keputusan teknis dan alasannya dicatat di [docs/decisions.md](docs/decisions.md).
