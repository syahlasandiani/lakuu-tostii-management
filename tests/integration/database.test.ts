import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";

// Memastikan aplikasi bisa terhubung ke PostgreSQL lokal (docker compose up -d).
describe("koneksi database", () => {
  afterAll(() => prisma.$disconnect());

  it("menjawab kueri sederhana", async () => {
    const [row] = await prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
    expect(row.ok).toBe(1);
  });
});
