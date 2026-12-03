import { describe, expect, it } from "vitest";

import {
  createCategory,
  createItem,
  deleteItem,
  renameCategory,
  updateItem,
} from "@/server/services/items";
import {
  addPurchaseMovement,
  contextFor,
  inRollback,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
} from "../support/db";

describe("master barang", () => {
  it("satuan bisa diubah selama barang belum punya mutasi", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const item = await tx.item.findUniqueOrThrow({ where: { code: "BHN-007" } });
      const updated = await updateItem(tx, user, item.id, {
        code: item.code,
        name: item.name,
        categoryId: item.categoryId,
        unit: "pack",
      });
      expect(updated.unit).toBe("pack");
    });
  });

  it("satuan terkunci setelah barang punya mutasi", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const gula = await tx.item.findUniqueOrThrow({ where: { code: "BHN-002" } });
      const pusat = await tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } });
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "50",
        date: "2026-10-10",
      });
      await expect(
        updateItem(tx, user, gula.id, {
          code: gula.code,
          name: gula.name,
          categoryId: gula.categoryId,
          unit: "gram",
        }),
      ).rejects.toMatchObject({ code: "UNIT_LOCKED" });
      // Nama tetap boleh diubah.
      const renamed = await updateItem(tx, user, gula.id, {
        code: gula.code,
        name: "Gula pasir putih",
        categoryId: gula.categoryId,
        unit: gula.unit,
      });
      expect(renamed.name).toBe("Gula pasir putih");
    });
  });

  it("membuat barang beserta harga awal dan mencatat log perubahan", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const kategori = await tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } });
      const item = await createItem(tx, user, {
        code: "BHN-099",
        name: "Choco powder",
        categoryId: kategori.id,
        unit: "gram",
        pricePerUnit: "2800",
        priceEffectiveFrom: "2026-10-01",
      });
      expect(await tx.itemPrice.count({ where: { itemId: item.id } })).toBe(1);
      const itemLog = await tx.auditLog.findFirst({
        where: { tableName: "items", recordId: String(item.id), action: "create" },
      });
      const priceLog = await tx.auditLog.findFirst({
        where: {
          tableName: "item_prices",
          action: "create",
          // Isi log memakai nama kolom gaya database (spesifikasi 3.18).
          newValues: { path: ["item_id"], equals: item.id },
        },
      });
      expect(itemLog?.changedById).toBe(user.userId);
      expect(priceLog?.changedById).toBe(user.userId);
    });
  });

  it("menolak kode barang yang sudah dipakai", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const kategori = await tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } });
      await expect(
        createItem(tx, user, {
          code: "BHN-001",
          name: "UHT kedua",
          categoryId: kategori.id,
          unit: "liter",
          pricePerUnit: "17000",
          priceEffectiveFrom: "2026-10-01",
        }),
      ).rejects.toMatchObject({ code: "CODE_TAKEN" });
    });
  });

  it("admin outlet tidak boleh mengubah master barang", async () => {
    await inRollback(async (tx) => {
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      const item = await tx.item.findUniqueOrThrow({ where: { code: "BHN-001" } });
      await expect(
        updateItem(tx, admin, item.id, {
          code: item.code,
          name: "Ganti",
          categoryId: item.categoryId,
          unit: item.unit,
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });

  // Kasus uji 19: barang tanpa riwayat dihapus permanen, barang yang sudah dibeli dinonaktifkan.
  it("hapus barang: permanen bila belum punya riwayat, nonaktif bila sudah", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const category = await tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } });
      const pusat = await tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } });
      const fields = { categoryId: category.id, unit: "kg" as const };
      const fresh = await createItem(tx, user, {
        ...fields,
        code: "UJI-HAPUS-1",
        name: "Barang belum dipakai",
        pricePerUnit: "1000",
        priceEffectiveFrom: "2026-10-01",
      });
      const used = await createItem(tx, user, {
        ...fields,
        code: "UJI-HAPUS-2",
        name: "Barang sudah dibeli",
        pricePerUnit: "1000",
        priceEffectiveFrom: "2026-10-01",
      });
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: used.id,
        warehouseId: pusat.id,
        quantity: "2",
        date: "2026-10-10",
      });

      expect(await deleteItem(tx, user, fresh.id)).toBe("deleted");
      expect(await tx.item.count({ where: { id: fresh.id } })).toBe(0);
      expect(await tx.itemPrice.count({ where: { itemId: fresh.id } })).toBe(0);

      expect(await deleteItem(tx, user, used.id)).toBe("deactivated");
      expect(await tx.item.findUniqueOrThrow({ where: { id: used.id } })).toMatchObject({
        status: "inactive",
      });
      expect(await tx.stockMovement.count({ where: { itemId: used.id } })).toBe(1);
    });
  });

  it("nama kategori unik tanpa membedakan huruf besar-kecil dan bisa diganti", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      await expect(createCategory(tx, user, "bahan kering")).rejects.toMatchObject({
        code: "NAME_TAKEN",
        message: "Kategori bahan kering sudah ada.",
      });
      const category = await createCategory(tx, user, "Minuman uji");
      await renameCategory(tx, user, category.id, "Minuman");
      expect(await tx.category.findUniqueOrThrow({ where: { id: category.id } })).toMatchObject({
        name: "Minuman",
      });
      await expect(renameCategory(tx, user, category.id, "KEMASAN")).rejects.toMatchObject({
        code: "NAME_TAKEN",
      });
    });
  });
});
