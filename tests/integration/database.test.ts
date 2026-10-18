import { describe, expect, it } from "vitest";

import { db } from "@/server/db";

describe("database uji", () => {
  it("sudah dimigrasi dan berisi data contoh", async () => {
    // Pengujian browser bisa menambah data, jadi yang diperiksa adalah isi seed-nya.
    // Gudang dari seed; pengujian browser menambah "Outlet E2E ..." di luar daftar ini.
    expect(
      await db.warehouse.count({
        where: { name: { in: ["Pusat", "Tostii", "Lakuu FIB", "Lakuu Soedarto"] } },
      }),
    ).toBe(4);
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
});
