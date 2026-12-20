import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import {
  SUGGEST_MIN_RECAP_DAYS,
  SUGGEST_WINDOW_DAYS,
  suggestStockLevels,
} from "@/lib/stock-suggestion";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { getPurchaseHistory, type PurchaseHistoryRow } from "@/server/services/purchase-queries";
import { averageDailyUsage } from "@/server/services/usage-stats";
import { toDbDate, type DateKey } from "@/server/time";

// Data halaman master. Hanya Super Admin; semua angka dikirim sebagai teks desimal.

export type MasterItem = {
  id: number;
  code: string;
  name: string;
  categoryId: number;
  category: string;
  unit: string;
  status: string;
  // Tanggal kedaluwarsa wajib diisi saat pembelian.
  requiresExpiry: boolean;
  hasMovements: boolean;
  // targetStock: stok maksimum di Pusat, target stok di outlet; null bila belum diatur.
  warehouses: { warehouseId: number; name: string; minStock: string; targetStock: string | null }[];
};

const itemInclude = {
  category: { select: { name: true } },
  warehouseItems: {
    include: { warehouse: { select: { name: true } } },
    orderBy: { warehouseId: "asc" },
  },
} satisfies Prisma.ItemInclude;

type ItemWithMaster = Prisma.ItemGetPayload<{ include: typeof itemInclude }>;

function toMasterItem(item: ItemWithMaster, hasMovements: boolean): MasterItem {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    categoryId: item.categoryId,
    category: item.category.name,
    unit: item.unit,
    status: item.status,
    requiresExpiry: item.requiresExpiry,
    hasMovements,
    warehouses: item.warehouseItems.map((entry) => ({
      warehouseId: entry.warehouseId,
      name: entry.warehouse.name,
      minStock: entry.minStock.toString(),
      targetStock: entry.targetStock?.toString() ?? null,
    })),
  };
}

const masterOptions = (tx: Tx) =>
  Promise.all([
    tx.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    tx.warehouse.findMany({
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, name: true, type: true },
    }),
  ]);

// Pilihan kategori dan gudang untuk halaman Tambah barang.
export async function getItemFormOptions(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const [categories, warehouses] = await masterOptions(tx);
  return { categories, warehouses };
}

export async function getMasterItems(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const [items, [categories, warehouses], movementCounts] = await Promise.all([
    tx.item.findMany({
      where: { status: { in: ["active", "inactive"] } },
      orderBy: { code: "asc" },
      include: itemInclude,
    }),
    masterOptions(tx),
    tx.stockMovement.groupBy({ by: ["itemId"], _count: { _all: true } }),
  ]);
  const withMovements = new Set(movementCounts.map((row) => row.itemId));
  const rows = items.map((item) => toMasterItem(item, withMovements.has(item.id)));
  return { items: rows, categories, warehouses };
}

export type StockSuggestion = {
  warehouseId: number;
  averageDaily: string;
  minStock: string;
  targetStock: string;
};

// Rincian satu barang (spesifikasi 5.3): data master, riwayat pembelian, dan stok saat ini di setiap
// gudang beserta stok minimumnya.
export async function getMasterItem(tx: Tx, user: UserContext, itemId: number, today: DateKey) {
  assertSuperAdmin(user);
  const [item, [categories, warehouses], stock, purchases] = await Promise.all([
    tx.item.findFirst({
      where: { id: itemId, status: { in: ["active", "inactive"] } },
      include: itemInclude,
    }),
    masterOptions(tx),
    tx.stockMovement.groupBy({
      by: ["warehouseId"],
      where: { itemId, date: { lte: toDbDate(today) } },
      _sum: { quantity: true },
    }),
    getPurchaseHistory(tx, user, itemId),
  ]);
  if (!item) return null;
  const master = toMasterItem(item, stock.length > 0);
  // Saran stok minimum dan target per outlet dari pemakaian 14 hari terakhir (src/lib/stock-suggestion.ts).
  const suggestions: StockSuggestion[] = [];
  for (const warehouse of warehouses.filter((entry) => entry.type === "outlet")) {
    const average = (
      await averageDailyUsage(tx, warehouse.id, today, [itemId], {
        days: SUGGEST_WINDOW_DAYS,
        minDays: SUGGEST_MIN_RECAP_DAYS,
      })
    ).get(itemId);
    if (!average) continue;
    const levels = suggestStockLevels(average.toNumber(), item.unit);
    suggestions.push({
      warehouseId: warehouse.id,
      averageDaily: average.toString(),
      minStock: String(levels.minStock),
      targetStock: String(levels.targetStock),
    });
  }
  return {
    suggestions,
    item: master,
    purchases: purchases satisfies PurchaseHistoryRow[],
    categories,
    warehouses,
    stock: warehouses.map((warehouse) => {
      const registered = master.warehouses.find((entry) => entry.warehouseId === warehouse.id);
      return {
        warehouseId: warehouse.id,
        name: warehouse.name,
        registered: Boolean(registered),
        minStock: registered?.minStock ?? null,
        targetStock: registered?.targetStock ?? null,
        central: warehouse.type === "central",
        quantity:
          stock.find((row) => row.warehouseId === warehouse.id)?._sum.quantity?.toString() ?? "0",
      };
    }),
  };
}

export type MasterItemDetail = NonNullable<Awaited<ReturnType<typeof getMasterItem>>>;

// Akun admin outlet beserta outletnya, dan akun Super Admin (hanya dibuat lewat seed).
export type OutletAccount = {
  userId: number;
  name: string;
  email: string;
  warehouseId: number;
  outlet: string;
  active: boolean;
  mustChangePassword: boolean;
};

export async function getAccounts(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const [accounts, outlets, superAdmins] = await Promise.all([
    tx.user.findMany({
      where: { role: "outlet_admin" },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: { warehouse: { select: { id: true, name: true } } },
    }),
    tx.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    tx.user.findMany({
      where: { role: "super_admin" },
      orderBy: { id: "asc" },
      select: { id: true, name: true, email: true },
    }),
  ]);
  return {
    accounts: accounts.map((account): OutletAccount => ({
      userId: account.id,
      name: account.name,
      email: account.email,
      // Admin outlet selalu punya outlet (CHECK users_outlet_matches_role).
      warehouseId: account.warehouse!.id,
      outlet: account.warehouse!.name,
      active: account.isActive,
      mustChangePassword: account.mustChangePassword,
    })),
    outlets,
    superAdmins: superAdmins.map((admin) => ({
      userId: admin.id,
      name: admin.name,
      email: admin.email,
    })),
  };
}
