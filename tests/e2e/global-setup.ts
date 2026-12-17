import { execSync } from "node:child_process";

import "dotenv/config";

// Pengujian browser memakai database uji. Sebelum mulai: terapkan migrasi dan isi data contoh.
// Tidak ada penghapusan data: setiap tes membuat data dengan nama unik.
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL belum diisi di .env");
  // Barang contoh yang kecil dan tetap, bukan daftar barang asli. Kata sandi akun contoh selalu
  // "password123" (dipakai tes), tidak ikut kata sandi pribadi di .env.
  const env = {
    ...process.env,
    DATABASE_URL: url,
    SEED_DEMO_ITEMS: "true",
    SEED_SUPER_ADMIN_1_PASSWORD: "password123",
    SEED_SUPER_ADMIN_2_PASSWORD: "password123",
    SEED_OUTLET_ADMIN_PASSWORD: "password123",
  };
  execSync("npx prisma migrate deploy", { env, stdio: "ignore" });
  execSync("npx prisma db seed", { env, stdio: "ignore" });
  // Gudang contoh yang sudah dipakai tes sebelumnya dianggap sudah mulai (punya stok awal), seperti
  // sistem yang sudah go-live. Outlet uji baru di bawah tetap tanpa stok awal.
  execSync("npm run db:tandai-stok-awal", { env, stdio: "ignore" });

  // Outlet baru untuk jalannya pengujian ini, diteruskan ke semua tes lewat environment.
  const output = execSync("npx tsx tests/e2e/fresh-outlet.ts", { env, encoding: "utf8" });
  const outlet = JSON.parse(output.trim().split("\n").pop()!);
  process.env.E2E_OUTLET_NAME = outlet.name;
  process.env.E2E_OUTLET_ID = String(outlet.id);
  process.env.E2E_OUTLET_EMAIL = outlet.email;
}
