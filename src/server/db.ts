import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";
import { pgConfig } from "@/server/db-config";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg(pgConfig(process.env.DATABASE_URL));
  return new PrismaClient({ adapter });
}

// Satu instance dipakai ulang agar hot reload saat development tidak menumpuk koneksi.
export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

// Klien di dalam transaksi; semua fungsi layanan menerima ini supaya bisa digabung dalam satu transaksi.
export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
