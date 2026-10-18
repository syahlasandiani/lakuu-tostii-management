# Lakuu & Tostii Management

Aplikasi web untuk mengelola stok, pembelian dan reimburse, serta pemasukan harian dua usaha FNB:
Lakuu dan Tostii. Dibuat sebagai Tugas Akhir.

Status: login, master barang, harga, karyawan, pembelian, dan pengiriman sudah memakai database. Dashboard dan Activities
masih memakai data contoh dan disambungkan pada milestone berikutnya.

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

# 4. Buat tabel dan isi data contoh
npx prisma migrate dev
npx prisma db seed

# 5. Jalankan aplikasi, lalu buka http://localhost:3000
npm run dev
```

Untuk mematikan database: `docker compose stop`. Datanya tetap tersimpan.

### Akun contoh dari seed

| Peran                       | Email                                | Kata sandi  |
| --------------------------- | ------------------------------------ | ----------- |
| Super Admin                 | fasya@example.com, ninuk@example.com | password123 |
| Admin outlet Tostii         | admin.tostii@example.com             | password123 |
| Admin outlet Lakuu FIB      | admin.lakuu@example.com              | password123 |
| Admin outlet Lakuu Soedarto | admin.soedarto@example.com           | password123 |

Akun ini hanya untuk pengembangan. Email dan kata sandi Super Admin bisa diganti lewat `.env`.

Karyawan baru yang dibuat dari halaman Master data mendapat kata sandi sementara dari sistem
(tampil sekali setelah disimpan). Login dikunci 15 menit setelah 5 kali gagal berturut-turut.

### Persiapan go-live

Gudang yang belum punya riwayat stok diisi lewat **Stok saat ini > Atur stok awal** (tombolnya
hanya muncul selama masih ada gudang seperti itu). Semua barang terdaftar wajib diisi.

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

Setiap `npm run test:e2e` membuat satu outlet uji baru (`Outlet E2E ...`) di database uji,
karena Cek Stok hanya bisa dikirim sekali per outlet per hari.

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
  config/       daftar menu, gudang, kanal pemasukan
  features/     kode per fitur (stok, keuangan, activities, ...)
  lib/          fungsi bantu yang dipakai browser dan server (format dan baca angka)
  server/       khusus server: koneksi database, sesi login, izin, layanan, bentuk data per peran
storage/        foto nota saat pengembangan (tidak masuk git)
prisma/         skema database, migrasi, dan seed
tests/
  unit/         pengujian fungsi dan aturan
  integration/  pengujian yang memakai database
  e2e/          pengujian alur di browser
docs/           catatan keputusan
```

Keputusan teknis dan alasannya dicatat di [docs/decisions.md](docs/decisions.md).
