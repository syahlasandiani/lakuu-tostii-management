import { describe, expect, it } from "vitest";

import { db } from "@/server/db";

import { inRollback } from "../support/db";

describe("database uji", () => {
  it("sudah dimigrasi dan berisi data contoh", async () => {
    // Pengujian browser bisa menambah data, jadi yang diperiksa adalah isi seed-nya.
    // Gudang dari seed; pengujian browser menambah "Outlet E2E ..." di luar daftar ini.
    expect(
      await db.warehouse.count({ where: { name: { in: ["Pusat", "Tostii", "Lakuu"] } } }),
    ).toBe(3);
    expect(
      await db.item.count({ where: { code: { in: ["BHN-001", "BHN-008", "KMS-002"] } } }),
    ).toBe(3);
    expect(
      await db.user.count({ where: { email: { in: ["fasya@example.com", "ninuk@example.com"] } } }),
    ).toBe(2);
  });

  it("menolak gudang outlet tanpa usaha (batasan CHECK)", async () => {
    await expect(
      db.warehouse.create({ data: { name: "Outlet Liar", type: "outlet" } }),
    ).rejects.toThrow();
  });

  it("menolak gudang Pusat kedua (indeks unik parsial)", async () => {
    await expect(
      db.warehouse.create({ data: { name: "Pusat 2", type: "central" } }),
    ).rejects.toThrow();
  });

  it("menolak outlet kedua untuk satu usaha (indeks unik parsial)", async () => {
    const lakuu = await db.business.findUniqueOrThrow({ where: { name: "Lakuu" } });
    await expect(
      db.warehouse.create({ data: { name: "Lakuu 2", type: "outlet", businessId: lakuu.id } }),
    ).rejects.toThrow();
  });
});

describe("zona waktu koneksi", () => {
  it("waktu yang ditulis aplikasi sama dengan jam database (tidak bergeser 7 jam)", async () => {
    await inRollback(async (tx) => {
      const row = await tx.loginAttempt.create({
        data: { email: "zona.waktu@example.com", ip: "uji", succeeded: true },
      });
      const [check] = await tx.$queryRaw<{ seconds: number }[]>`
        select abs(extract(epoch from (now() - created_at)))::float as seconds
        from login_attempts where id = ${row.id}`;
      expect(check.seconds).toBeLessThan(60);
    });
  });
});
