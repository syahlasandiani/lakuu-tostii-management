import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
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
  hasMovements: boolean;
  currentPrice: { pricePerUnit: string; effectiveFrom: DateKey } | null;
  prices: { pricePerUnit: string; effectiveFrom: DateKey }[];
  warehouses: { warehouseId: number; name: string; minStock: string }[];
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

function toMasterItem(item: ItemWithMaster, hasMovements: boolean, today: DateKey): MasterItem {
  const prices = item.prices.map((price) => ({
    pricePerUnit: price.pricePerUnit.toString(),
    effectiveFrom: fromDbDate(price.effectiveFrom),
  }));
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    categoryId: item.categoryId,
    category: item.category.name,
    unit: item.unit,
    status: item.status,
    hasMovements,
    currentPrice: prices.find((price) => price.effectiveFrom <= today) ?? null,
    prices,
    warehouses: item.warehouseItems.map((entry) => ({
      warehouseId: entry.warehouseId,
      name: entry.warehouse.name,
      minStock: entry.minStock.toString(),
    })),
  };
}

const masterOptions = (tx: Tx) =>
  Promise.all([
    tx.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    tx.warehouse.findMany({
      orderBy: [{ type: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

export async function getMasterItems(tx: Tx, user: UserContext, today: DateKey) {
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
  const rows = items.map((item) => toMasterItem(item, withMovements.has(item.id), today));
  return { items: rows, categories, warehouses };
}

// Rincian satu barang (spesifikasi 5.3): data master, riwayat harga, dan stok saat ini di setiap
// gudang beserta stok minimumnya.
export async function getMasterItem(tx: Tx, user: UserContext, itemId: number, today: DateKey) {
  assertSuperAdmin(user);
  const [item, [categories, warehouses], stock] = await Promise.all([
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
  ]);
  if (!item) return null;
  const master = toMasterItem(item, stock.length > 0, today);
  return {
    item: master,
    categories,
    warehouses,
    stock: warehouses.map((warehouse) => {
      const registered = master.warehouses.find((entry) => entry.warehouseId === warehouse.id);
      return {
        warehouseId: warehouse.id,
        name: warehouse.name,
        registered: Boolean(registered),
        minStock: registered?.minStock ?? null,
        quantity:
          stock.find((row) => row.warehouseId === warehouse.id)?._sum.quantity?.toString() ?? "0",
      };
    }),
  };
}

export type MasterItemDetail = NonNullable<Awaited<ReturnType<typeof getMasterItem>>>;

// Akun boleh belum ada (spesifikasi 4.3): userId, email, dan status akun kosong.
export type MasterEmployee = {
  id: number;
  userId: number | null;
  name: string;
  email: string | null;
  warehouseId: number;
  outlet: string;
  position: string | null;
  type: "permanent" | "intern";
  startDate: DateKey | null;
  status: "active" | "inactive";
  mustChangePassword: boolean;
  accountActive: boolean;
};

export async function getMasterEmployees(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const [employees, outlets, superAdmins] = await Promise.all([
    tx.employee.findMany({
      orderBy: [{ status: "asc" }, { name: "asc" }],
      include: {
        warehouse: { select: { name: true } },
        user: { select: { email: true, mustChangePassword: true, isActive: true } },
      },
    }),
    tx.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
    // Akun super admin hanya dibuat lewat seed; di layar hanya bisa direset kata sandinya.
    tx.user.findMany({
      where: { role: "super_admin" },
      orderBy: { id: "asc" },
      select: { id: true, name: true, email: true, mustChangePassword: true },
    }),
  ]);
  const rows: MasterEmployee[] = employees.map((employee) => ({
    id: employee.id,
    userId: employee.userId,
    name: employee.name,
    email: employee.user?.email ?? null,
    warehouseId: employee.warehouseId,
    outlet: employee.warehouse.name,
    position: employee.position,
    type: employee.type,
    startDate: employee.startDate ? fromDbDate(employee.startDate) : null,
    status: employee.status,
    mustChangePassword: employee.user?.mustChangePassword ?? false,
    accountActive: employee.user?.isActive ?? false,
  }));
  return {
    employees: rows,
    outlets,
    superAdmins: superAdmins.map((admin) => ({
      userId: admin.id,
      name: admin.name,
      email: admin.email,
      mustChangePassword: admin.mustChangePassword,
    })),
  };
}
