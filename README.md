# Lakuu & Tostii Management

Aplikasi web untuk mengelola stok, pembelian dan reimburse, serta pemasukan harian dua usaha FNB:
Lakuu dan Tostii. Dibuat sebagai Tugas Akhir.

Status: tampilan masih memakai data contoh; penyambungan ke database dikerjakan per milestone.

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

# 4. Siapkan kode akses database
npx prisma generate

# 5. Jalankan aplikasi, lalu buka http://localhost:3000
npm run dev
```

Untuk mematikan database: `docker compose stop`. Datanya tetap tersimpan.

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
  lib/          fungsi bantu (format angka, koneksi database)
prisma/         skema database
tests/
  unit/         pengujian fungsi dan aturan
  integration/  pengujian yang memakai database
  e2e/          pengujian alur di browser
docs/           catatan keputusan
```

Keputusan teknis dan alasannya dicatat di [docs/decisions.md](docs/decisions.md).
