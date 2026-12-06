import "server-only";

import { Prisma, type ItemStatus, type Unit } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { addPrice } from "@/server/services/prices";
import type { DateKey } from "@/server/time";

type ItemFields = {
  code: string;
  name: string;
  categoryId: number;
  unit: Unit;
  // Tanggal kedaluwarsa wajib diisi saat pembelian (barang mudah basi). Kosong = tidak diubah
  // (barang baru: tidak wajib).
  requiresExpiry?: boolean;
};

// Kode barang (spesifikasi 3.3): maksimal 30 karakter, hanya huruf, angka, titik, strip, dan garis
// bawah; selalu huruf besar; unik tanpa membedakan huruf besar-kecil.
export const ITEM_CODE_PATTERN = /^[A-Za-z0-9._-]{1,30}$/;

async function assertCodeFree(tx: Tx, code: string, exceptId?: number) {
  if (!ITEM_CODE_PATTERN.test(code)) {
    throw new BusinessError(
      "INVALID_INPUT",
      "Kode maksimal 30 karakter: huruf, angka, titik, strip, atau garis bawah.",
    );
  }
  const other = await tx.item.findFirst({
    where: { code: { equals: code, mode: "insensitive" } },
    select: { id: true },
  });
  if (other && other.id !== exceptId) {
    throw new BusinessError("CODE_TAKEN", `Kode ${code} sudah dipakai barang lain.`);
  }
}

export async function createItem(
  tx: Tx,
  user: UserContext,
  // Harga awal opsional (spesifikasi 5.3, Tambah barang).
  input: ItemFields & { pricePerUnit: string | null; priceEffectiveFrom: DateKey },
) {
  assertSuperAdmin(user);
  input = { ...input, code: input.code.toUpperCase() };
  await assertCodeFree(tx, input.code);
  const item = await tx.item.create({
    data: {
      code: input.code,
      name: input.name,
      categoryId: input.categoryId,
      unit: input.unit,
      requiresExpiry: input.requiresExpiry ?? false,
    },
  });
  await writeAudit(tx, {
    tableName: "items",
    recordId: item.id,
    action: "create",
    newValues: {
      code: item.code,
      name: item.name,
      categoryId: item.categoryId,
      unit: item.unit,
      requiresExpiry: item.requiresExpiry,
    },
    userId: user.userId,
  });
  if (input.pricePerUnit !== null) {
    await addPrice(tx, user, {
      itemId: item.id,
      pricePerUnit: input.pricePerUnit,
      effectiveFrom: input.priceEffectiveFrom,
    });
  }
  return item;
}

// Satuan tidak bisa diubah setelah barang punya mutasi (briefing: Satuan dan harga).
export async function updateItem(tx: Tx, user: UserContext, itemId: number, input: ItemFields) {
  assertSuperAdmin(user);
  const before = await tx.item.findUnique({ where: { id: itemId } });
  if (!before) throw new BusinessError("NOT_FOUND");
  input = {
    ...input,
    code: input.code.toUpperCase(),
    requiresExpiry: input.requiresExpiry ?? before.requiresExpiry,
  };
  await assertCodeFree(tx, input.code, itemId);

  // Simpan tanpa perubahan tidak menulis log (spesifikasi 3.18).
  if (
    before.code === input.code &&
    before.name === input.name &&
    before.categoryId === input.categoryId &&
    before.unit === input.unit &&
    before.requiresExpiry === input.requiresExpiry
  ) {
    return before;
  }

  if (before.unit !== input.unit) {
    const hasMovements = await tx.stockMovement.count({ where: { itemId }, take: 1 });
    if (hasMovements > 0) throw new BusinessError("UNIT_LOCKED");
  }

  const after = await tx.item.update({ where: { id: itemId }, data: input });
  await writeAudit(tx, {
    tableName: "items",
    recordId: itemId,
    action: "update",
    oldValues: {
      code: before.code,
      name: before.name,
      categoryId: before.categoryId,
      unit: before.unit,
      requiresExpiry: before.requiresExpiry,
    },
    newValues: {
      code: after.code,
      name: after.name,
      categoryId: after.categoryId,
      unit: after.unit,
      requiresExpiry: after.requiresExpiry,
    },
    userId: user.userId,
  });
  return after;
}

// Barang tidak dihapus; dinonaktifkan supaya riwayatnya tetap utuh.
export async function setItemStatus(tx: Tx, user: UserContext, itemId: number, status: ItemStatus) {
  assertSuperAdmin(user);
  const before = await tx.item.findUnique({ where: { id: itemId }, select: { status: true } });
  if (!before) throw new BusinessError("NOT_FOUND");
  await tx.item.update({ where: { id: itemId }, data: { status } });
  await writeAudit(tx, {
    tableName: "items",
    recordId: itemId,
    action: "update",
    oldValues: { status: before.status },
    newValues: { status },
    userId: user.userId,
  });
}

// Hapus barang (spesifikasi 3.17): permanen beserta harga dan pendaftaran gudangnya bila belum
// punya riwayat (mutasi stok atau dokumen yang merujuk); selain itu dinonaktifkan supaya riwayat
// stoknya tetap utuh.
export async function deleteItem(tx: Tx, user: UserContext, itemId: number) {
  assertSuperAdmin(user);
  const item = await tx.item.findUnique({
    where: { id: itemId },
    include: {
      _count: {
        select: {
          stockMovements: true,
          purchaseItems: true,
          shipmentItems: true,
          stockCounts: true,
        },
      },
    },
  });
  if (!item) throw new BusinessError("NOT_FOUND");
  const history = Object.values(item._count).reduce((sum, count) => sum + count, 0);

  if (history > 0) {
    if (item.status !== "inactive") await setItemStatus(tx, user, itemId, "inactive");
    return "deactivated" as const;
  }
  await tx.itemPrice.deleteMany({ where: { itemId } });
  await tx.warehouseItem.deleteMany({ where: { itemId } });
  await tx.item.delete({ where: { id: itemId } });
  await writeAudit(tx, {
    tableName: "items",
    recordId: itemId,
    action: "delete",
    oldValues: { code: item.code, name: item.name, unit: item.unit },
    userId: user.userId,
  });
  return "deleted" as const;
}

// Mendaftarkan barang ke gudang (atau mengubah stok minimum dan targetnya); daftar gudang menentukan
// isi form rekap stok. Target (stok maksimum di Pusat) boleh kosong, tetapi bila diisi tidak boleh
// lebih kecil dari stok minimum.
export async function setWarehouseItems(
  tx: Tx,
  user: UserContext,
  itemId: number,
  entries: { warehouseId: number; minStock: string; targetStock?: string | null }[],
) {
  assertSuperAdmin(user);
  for (const entry of entries) {
    if (entry.targetStock == null) continue;
    const target = new Prisma.Decimal(entry.targetStock);
    if (target.lessThanOrEqualTo(0) || target.lessThan(entry.minStock)) {
      throw new BusinessError(
        "INVALID_INPUT",
        "Target stok harus lebih dari 0 dan tidak boleh lebih kecil dari stok minimum.",
      );
    }
  }
  const before = await tx.warehouseItem.findMany({
    where: { itemId },
    select: { warehouseId: true, minStock: true, targetStock: true },
  });
  const keep = new Set(entries.map((entry) => entry.warehouseId));

  // Barang yang sudah punya mutasi di suatu gudang tidak boleh dicabut dari gudang itu.
  for (const old of before) {
    if (keep.has(old.warehouseId)) continue;
    const used = await tx.stockMovement.count({
      where: { itemId, warehouseId: old.warehouseId },
      take: 1,
    });
    if (used > 0) {
      throw new BusinessError(
        "INVALID_INPUT",
        "Barang ini sudah punya riwayat stok di gudang tersebut, jadi tidak bisa dicabut.",
      );
    }
  }

  await tx.warehouseItem.deleteMany({ where: { itemId, warehouseId: { notIn: [...keep] } } });
  for (const entry of entries) {
    await tx.warehouseItem.upsert({
      where: { itemId_warehouseId: { itemId, warehouseId: entry.warehouseId } },
      create: {
        itemId,
        warehouseId: entry.warehouseId,
        minStock: entry.minStock,
        targetStock: entry.targetStock ?? null,
      },
      update: { minStock: entry.minStock, targetStock: entry.targetStock ?? null },
    });
  }
  await writeAudit(tx, {
    tableName: "warehouse_items",
    recordId: itemId,
    action: "update",
    oldValues: { warehouses: before },
    newValues: { warehouses: entries },
    userId: user.userId,
  });
}

// Nama kategori unik tanpa membedakan huruf besar-kecil (spesifikasi 3.3).
async function assertCategoryNameFree(tx: Tx, name: string, exceptId?: number) {
  const other = await tx.category.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (other) throw new BusinessError("NAME_TAKEN", `Kategori ${name} sudah ada.`);
}

export async function createCategory(tx: Tx, user: UserContext, name: string) {
  assertSuperAdmin(user);
  await assertCategoryNameFree(tx, name);
  const category = await tx.category.create({ data: { name } });
  await writeAudit(tx, {
    tableName: "categories",
    recordId: category.id,
    action: "create",
    newValues: { name },
    userId: user.userId,
  });
  return category;
}

// Ubah nama kategori. Tidak ada hapus kategori (spesifikasi 5.3).
export async function renameCategory(tx: Tx, user: UserContext, categoryId: number, name: string) {
  assertSuperAdmin(user);
  const before = await tx.category.findUnique({ where: { id: categoryId } });
  if (!before) throw new BusinessError("NOT_FOUND");
  // Simpan tanpa perubahan tidak menulis log.
  if (before.name === name) return;
  await assertCategoryNameFree(tx, name, categoryId);
  await tx.category.update({ where: { id: categoryId }, data: { name } });
  await writeAudit(tx, {
    tableName: "categories",
    recordId: categoryId,
    action: "update",
    oldValues: { name: before.name },
    newValues: { name },
    userId: user.userId,
  });
}
