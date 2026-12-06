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
import { lastPurchasePrices } from "@/server/services/prices";
import {
  getPurchasePriceHistory,
  type PurchasePriceHistoryRow,
} from "@/server/services/purchase-queries";
import { averageDailyUsage } from "@/server/services/usage-stats";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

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
  // Harga terkini: yang paling baru antara harga pembelian terakhir dan harga master (lihat
  // getPriceOn). prices hanya riwayat harga master.
  currentPrice: {
    pricePerUnit: string;
    effectiveFrom: DateKey;
    source: "purchase" | "master";
  } | null;
  prices: { pricePerUnit: string; effectiveFrom: DateKey }[];
  // targetStock: stok maksimum di Pusat, target stok di outlet; null bila belum diatur.
  warehouses: { warehouseId: number; name: string; minStock: string; targetStock: string | null }[];
};

const itemInclude = {
  category: { select: { name: true } },
  prices: { orderBy: { effectiveFrom: "desc" } },
  warehouseItems: {
    include: { warehouse: { select: { name: true } } },
    orderBy: { warehouseId: "asc" },
  },
} satisfies Prisma.ItemInclude;

type ItemWithMaster = Prisma.ItemGetPayload<{ include: typeof itemInclude }>;

type LastPurchasePrices = Awaited<ReturnType<typeof lastPurchasePrices>>;

function toMasterItem(
  item: ItemWithMaster,
  hasMovements: boolean,
  today: DateKey,
  purchasePrices: LastPurchasePrices,
): MasterItem {
  const prices = item.prices.map((price) => ({
    pricePerUnit: price.pricePerUnit.toString(),
    effectiveFrom: fromDbDate(price.effectiveFrom),
  }));
  const master = prices.find((price) => price.effectiveFrom <= today);
  const bought = purchasePrices.get(item.id);
  // Tanggal sama: harga pembelian yang dipakai (sama dengan getPriceOn).
  const currentPrice =
    bought && (!master || bought.effectiveFrom >= master.effectiveFrom)
      ? {
          pricePerUnit: bought.pricePerUnit.toString(),
          effectiveFrom: bought.effectiveFrom,
          source: "purchase" as const,
        }
      : master
        ? { ...master, source: "master" as const }
        : null;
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
    currentPrice,
    prices,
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
      orderBy: [{ type: "asc" }, { id: "asc" }],
      select: { id: true, name: true, type: true },
    }),
  ]);

// Pilihan kategori dan gudang untuk halaman Tambah barang.
export async function getItemFormOptions(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const [categories, warehouses] = await masterOptions(tx);
  return { categories, warehouses };
}

export async function getMasterItems(tx: Tx, user: UserContext, today: DateKey) {
  assertSuperAdmin(user);
  const [items, [categories, warehouses], movementCounts, purchasePrices] = await Promise.all([
    tx.item.findMany({
      where: { status: { in: ["active", "inactive"] } },
      orderBy: { code: "asc" },
      include: itemInclude,
    }),
    masterOptions(tx),
    tx.stockMovement.groupBy({ by: ["itemId"], _count: { _all: true } }),
    lastPurchasePrices(tx, today),
  ]);
  const withMovements = new Set(movementCounts.map((row) => row.itemId));
  const rows = items.map((item) =>
    toMasterItem(item, withMovements.has(item.id), today, purchasePrices),
  );
  return { items: rows, categories, warehouses };
}

export type StockSuggestion = {
  warehouseId: number;
  averageDaily: string;
  minStock: string;
  targetStock: string;
};

// Rincian satu barang (spesifikasi 5.3): data master, riwayat harga, dan stok saat ini di setiap
// gudang beserta stok minimumnya.
export async function getMasterItem(tx: Tx, user: UserContext, itemId: number, today: DateKey) {
  assertSuperAdmin(user);
  const [item, [categories, warehouses], stock, purchasePrices, priceHistory] = await Promise.all([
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
    lastPurchasePrices(tx, today),
    getPurchasePriceHistory(tx, user, itemId),
  ]);
  if (!item) return null;
  const master = toMasterItem(item, stock.length > 0, today, purchasePrices);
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
    priceHistory: priceHistory satisfies PurchasePriceHistoryRow[],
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
      orderBy: { id: "asc" },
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
