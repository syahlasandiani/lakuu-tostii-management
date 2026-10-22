import { describe, expect, it } from "vitest";

import { getOutletStock, getSuperStock } from "@/server/dto/stock";
import {
  addPurchaseMovement,
  contextFor,
  inRollback,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
} from "../support/db";

// Kata yang tidak boleh muncul sebagai kunci data apa pun yang dikirim ke admin outlet.
const FORBIDDEN = /price|value|nominal|amount|salary|harga|nilai|gaji/i;

function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => [key, ...keysOf(child)]);
  }
  return [];
}

// Kasus uji wajib 7 (bagian data): admin outlet tidak pernah menerima harga, nilai, atau nominal.
describe("pembatasan harga untuk admin outlet", () => {
  it("data stok admin outlet tidak memuat kunci harga atau nilai", async () => {
    await inRollback(async (tx) => {
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      const telur = await tx.item.findUniqueOrThrow({ where: { code: "BHN-003" } });
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: telur.id,
        warehouseId: admin.warehouseId!,
        quantity: "30",
        date: "2026-10-10",
      });

      const rows = await getOutletStock(tx, admin, admin.warehouseId!, "2026-10-14");
      expect(rows.find((row) => row.code === "BHN-003")?.quantity).toBe("30");
      expect(keysOf(rows).filter((key) => FORBIDDEN.test(key))).toEqual([]);
    });
  });

  it("admin outlet tidak bisa membaca stok gudang lain", async () => {
    await inRollback(async (tx) => {
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      const lakuu = await tx.warehouse.findUniqueOrThrow({ where: { name: "Lakuu FIB" } });
      await expect(getOutletStock(tx, admin, lakuu.id, "2026-10-14")).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });
  });

  it("admin Lakuu FIB tidak bisa membaca stok outlet Lakuu lain walau satu usaha", async () => {
    await inRollback(async (tx) => {
      const admin = await contextFor(tx, "admin.lakuu@example.com");
      expect(admin).toMatchObject({ businessName: "Lakuu", warehouseName: "Lakuu FIB" });
      const lakuu = await tx.business.findUniqueOrThrow({ where: { name: "Lakuu" } });
      const other = await tx.warehouse.create({
        data: { name: "Lakuu Outlet Uji", type: "outlet", businessId: lakuu.id },
      });
      await expect(getOutletStock(tx, admin, other.id, "2026-10-14")).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });
  });

  it("Super Admin menerima harga dan nilai stok", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const pusat = await tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } });
      const gula = await tx.item.findUniqueOrThrow({ where: { code: "BHN-002" } });
      // Database uji bisa sudah berisi pembelian dari tes lain, jadi yang diperiksa adalah pertambahannya.
      const before = (await getSuperStock(tx, user, pusat.id, "2026-10-14")).find(
        (row) => row.code === "BHN-002",
      )!;
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "50",
        date: "2026-10-10",
      });
      const after = (await getSuperStock(tx, user, pusat.id, "2026-10-14")).find(
        (row) => row.code === "BHN-002",
      )!;
      expect(Number(after.quantity) - Number(before.quantity)).toBe(50);
      expect(after.pricePerUnit).toBe("17000");
      expect(Number(after.value)).toBe(Number(after.quantity) * 17000);
    });
  });
});
