# Lakuu & Tostii Management

Aplikasi web untuk mengelola stok, pembelian dan reimburse, pemasukan, absensi dan gaji, serta laba rugi
dua usaha FNB: Lakuu dan Tostii (satu outlet per usaha). Dibuat sebagai Tugas Akhir.

Acuan sistem: [docs/Spesifikasi-Sistem-Laku-Kopi-Tosti.pdf](docs/Spesifikasi-Sistem-Laku-Kopi-Tosti.pdf).
Perbedaan yang disengaja dengan dokumen itu dicatat di [docs/decisions.md](docs/decisions.md).

## Fitur

**Super Admin** (Fasya, Ninuk), enam menu dalam tiga kelompok. Halaman lain dibuka lewat tab di
dalam menunya:

| Kelompok           | Menu             | Isi                                                                                                                               |
| ------------------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Operasional Harian | Dashboard        | Perlu Tindakan, status laporan karyawan hari ini, barang menipis, reimburse, laba bersih draf, riwayat 7 hari, koreksi rekap stok |
|                    | Stok             | Tab Stok (per lokasi, bandingkan 3 hari, atur stok awal), Pembelian (foto nota), Pengiriman (Pusat ke outlet)                     |
|                    | Operasional      | Biaya listrik, iuran, internet, lain-lain per outlet; insentif tampil otomatis                                                    |
| Data Master        | Karyawan         | Karyawan dan akun, absensi per karyawan, tarif gaji, akun super admin, lokasi outlet untuk absensi                                |
|                    | Barang           | Tab Barang (harga bertanggal, gudang terdaftar), Kategori, Impor Excel                                                            |
| Keuangan           | Laporan Keuangan | Tab Laba Rugi (akhiri bulan), Pemasukan (koreksi), Pembelian dan Reimburse, Operasional, Gaji, Riwayat Aktivitas                  |

**Karyawan (admin outlet)**, setiap karyawan punya akun: Dashboard (tiga tugas hari ini), Laporan
Pemasukan tunai dan QRIS, Rekap Stok, dan Absensi (tombol masuk/pulang dengan lokasi HP). Karyawan tidak
pernah menerima harga, nilai, nominal nota, atau gaji (dijaga di server dan dengan tes otomatis).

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

Karyawan baru yang dibuat dari menu Karyawan mendapat kata sandi sementara dari sistem
(tampil sekali setelah disimpan). Login ditolak 15 menit bila 5 kali gagal untuk email dan IP yang
sama.

### Persiapan go-live

1. Lengkapi harga dan stok minimum di **Barang** (barang baru bisa lewat **Barang › Impor Excel**).
2. Atur lokasi tiap outlet di **Karyawan › Lokasi outlet untuk absensi** (paling mudah sambil
   berdiri di outlet).
3. Buat karyawan beserta akunnya di **Karyawan**.
4. Isi stok awal tiap gudang lewat **Stok › Atur Stok Awal** (tombolnya hanya muncul selama masih
   ada gudang tanpa riwayat stok).

Absensi memakai lokasi HP, jadi aplikasi produksi wajib diakses lewat HTTPS.

### Zona waktu

Tanggal bisnis memakai WIB (`APP_TIMEZONE`). Koneksi aplikasi ke PostgreSQL selalu memakai zona
sesi UTC (`src/server/db-config.ts`) supaya waktu kejadian tersimpan benar; jangan menambah
koneksi Prisma baru tanpa `pgConfig`.

### Database uji

`npm test` dan `npm run test:e2e` memakai database terpisah (`TEST_DATABASE_URL`), jadi data
pengembangan tidak tersentuh. Database ini dibuat otomatis saat volume Docker dibuat pertama kali.
Bila volume Docker sudah ada sebelumnya, buat sekali secara manual:

```bash
docker compose exec db psql -U postgres -c "create database stok_lakuu_tostii_test"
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
  config/       daftar menu dan aturan absensi (pembulatan, radius)
  features/     kode per fitur (stok, pemasukan, absensi, gaji, keuangan, ...)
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
