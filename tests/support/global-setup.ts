import { execSync } from "node:child_process";

import "dotenv/config";

// Tes integrasi memakai database terpisah supaya data pengembangan tidak tersentuh.
// Sebelum tes: terapkan semua migrasi lalu isi data contoh.
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL belum diisi di .env");
  const env = { ...process.env, DATABASE_URL: url };
  execSync("npx prisma migrate deploy", { env, stdio: "ignore" });
  execSync("npx prisma db seed", { env, stdio: "ignore" });
}
