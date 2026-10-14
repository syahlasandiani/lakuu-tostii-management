import { execSync } from "node:child_process";

import "dotenv/config";

// Pengujian browser memakai database uji. Sebelum mulai: terapkan migrasi dan isi data contoh.
// Tidak ada penghapusan data: setiap tes membuat data dengan nama unik.
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL belum diisi di .env");
  const env = { ...process.env, DATABASE_URL: url };
  execSync("npx prisma migrate deploy", { env, stdio: "ignore" });
  execSync("npx prisma db seed", { env, stdio: "ignore" });
}
