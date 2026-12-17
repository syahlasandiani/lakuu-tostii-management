import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { getStockLevels } from "@/server/services/stock";
import { averageDailyUsage } from "@/server/services/usage-stats";
import {
  fromDbDate,
  monthStartKey,
  previousDateKey,
  samePeriodLastMonth,
  toDbDate,
  todayKey,
  type DateKey,
} from "@/server/time";

// Dashboard sebagai kesimpulan, bukan data mentah (arahan dosen 17 Desember 2026): stok habis per
// gudang, barang yang paling cepat habis, pergerakan bulan ini, dan kiriman di jalan. Rinciannya
// tetap di halaman Stok dan berkas Excel.
//
// ASUMSI (menunggu client): perkiraan habis memakai rata-rata barang keluar per hari selama
// FORECAST_WINDOW_DAYS hari sebelum hari ini. Di outlet hanya hari dengan rekap terkirim yang
// dihitung (hari libur tidak); di Pusat semua hari sejak stok awal. Selama harinya kurang dari
// FORECAST_MIN_DAYS, perkiraan belum ditampilkan.
export const FORECAST_WINDOW_DAYS = 14;
export const FORECAST_MIN_DAYS = 7;
// Barang yang ditampilkan di tabel "Segera habis".
export const RUNNING_OUT_ROWS = 5;
// Barang keluar: pemakaian (rekap harian outlet) dan kiriman keluar (Gudang Pusat). Barang terbuang
// dan selisih opname tidak dihitung karena bukan pemakaian rutin.
const OUTFLOW_TYPES = ["usage", "shipment_out"] as const;

export type DayReport = {
  count: "open" | "completed" | "holiday";
  countAt: string | null;
  // Laporan stok terkirim tanpa barang yang diisi.
  noChange: boolean;
};

export type RunningOutRow = {
  itemId: number;
  name: string;
  unit: string;
  stock: string;
  // Rata-rata keluar per hari; null bila datanya belum cukup, "0" bila tidak dipakai.
  daily: string | null;
  // Perkiraan hari sampai habis (dibulatkan ke bawah); null bila tidak bisa diperkirakan.
  daysLeft: number | null;
};

export type ItemMovement = { itemId: number; name: string };

export type WarehouseSummary = {
  id: number;
  name: string;
  central: boolean;
  // Gudang yang belum punya stok awal belum dihitung (semua angka 0).
  opened: boolean;
  // Habis: sisa 0 atau kurang. Menipis: masih ada tapi di bawah stok minimum.
  out: number;
  low: number;
  // Barang habis di outlet yang stoknya masih ada di Pusat (bisa dikirim) dan yang tidak (harus
  // dibeli). Di Pusat semua barang habis harus dibeli, jadi sendable null.
  sendable: number | null;
  toBuy: number;
  forecastReady: boolean;
  runningOut: RunningOutRow[];
  movement: {
    // Jumlah barang yang keluar di bulan berjalan dan di rentang tanggal yang sama bulan lalu;
    // previousMoving null bila gudang belum punya stok awal di awal rentang bulan lalu.
    moving: number;
    previousMoving: number | null;
    // Barang terdaftar yang sama sekali tidak keluar bulan ini.
    idle: number;
    // Barang yang paling sering keluar (jumlah hari) dan yang keluarnya paling naik dari bulan lalu.
    mostFrequent: (ItemMovement & { days: number }) | null;
    topRise: (ItemMovement & { percent: number }) | null;
  };
};

const ZERO = new Prisma.Decimal(0);

export async function getDashboard(tx: Tx, user: UserContext, today: DateKey) {
  assertSuperAdmin(user);
  const dates = [today];
  while (dates.length < 7) dates.push(previousDateKey(dates[dates.length - 1]));
  const from = toDbDate(dates[dates.length - 1]);

  const warehouses = await tx.warehouse.findMany({
    orderBy: [{ type: "asc" }, { id: "asc" }],
    select: { id: true, name: true, type: true },
  });
  const outlets = warehouses.filter((warehouse) => warehouse.type === "outlet");

  const sessions = await tx.countSession.findMany({
    where: { type: "daily", date: { gte: from } },
    select: { warehouseId: true, date: true, status: true, noChange: true, completedAt: true },
  });

  const reportOf = (warehouseId: number, date: DateKey): DayReport => {
    const session = sessions.find(
      (row) => row.warehouseId === warehouseId && fromDbDate(row.date) === date,
    );
    const holiday = session?.status === "holiday";
    return {
      count: holiday ? "holiday" : session ? "completed" : "open",
      countAt: session && !holiday ? session.completedAt.toISOString() : null,
      noChange: Boolean(session?.noChange),
    };
  };

  const central = warehouses.find((warehouse) => warehouse.type === "central");
  const centralLevels = central ? await getStockLevels(tx, central.id, today) : new Map();
  const stock: WarehouseSummary[] = [];
  for (const warehouse of warehouses) {
    stock.push(
      await summarizeWarehouse(
        tx,
        warehouse,
        today,
        warehouse.type === "central" ? null : centralLevels,
      ),
    );
  }

  // Pembelian dan pengiriman bulan berjalan, sampai hari ini.
  const monthRange = { gte: toDbDate(monthStartKey(today)), lte: toDbDate(today) };
  const [purchaseCount, shipmentCount, inTransit] = await Promise.all([
    tx.purchase.count({ where: { date: monthRange } }),
    tx.shipment.count({ where: { date: monthRange, status: { not: "cancelled" } } }),
    tx.shipment.count({ where: { status: { in: ["prepared", "in_transit"] } } }),
  ]);

  return {
    dates,
    outlets: outlets.map((outlet) => ({
      id: outlet.id,
      name: outlet.name,
      days: dates.map((date) => ({ date, ...reportOf(outlet.id, date) })),
    })),
    stock,
    // Ringkasan lama untuk tampilan sekarang; diganti kontainer di tampilan Dashboard baru.
    lowStock: stock.map((row) => ({
      warehouseId: row.id,
      name: row.name,
      central: row.central,
      count: row.out + row.low,
      out: row.out,
    })),
    month: {
      purchases: purchaseCount,
      shipments: shipmentCount,
    },
    inTransit,
    shipments: await summarizeShipments(tx, today),
  };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;

async function summarizeWarehouse(
  tx: Tx,
  warehouse: { id: number; name: string; type: "central" | "outlet" },
  today: DateKey,
  centralLevels: Map<number, string> | null,
): Promise<WarehouseSummary> {
  const central = warehouse.type === "central";
  const [registered, levels, opening] = await Promise.all([
    tx.warehouseItem.findMany({
      where: { warehouseId: warehouse.id, item: { status: "active" } },
      select: { itemId: true, minStock: true, item: { select: { name: true, unit: true } } },
      orderBy: { item: { name: "asc" } },
    }),
    getStockLevels(tx, warehouse.id, today),
    tx.countSession.findFirst({
      where: { warehouseId: warehouse.id, type: "opening" },
      orderBy: { date: "asc" },
      select: { date: true },
    }),
  ]);
  const base = { id: warehouse.id, name: warehouse.name, central };
  if (!opening) {
    return {
      ...base,
      opened: false,
      out: 0,
      low: 0,
      sendable: central ? null : 0,
      toBuy: 0,
      forecastReady: false,
      runningOut: [],
      movement: { moving: 0, previousMoving: null, idle: 0, mostFrequent: null, topRise: null },
    };
  }
  const openedOn = fromDbDate(opening.date);
  const levelOf = (itemId: number) => new Prisma.Decimal(levels.get(itemId) ?? 0);
  const outItems = registered.filter((row) => levelOf(row.itemId).lessThanOrEqualTo(0));
  const low = registered.filter((row) => {
    const level = levelOf(row.itemId);
    return level.greaterThan(0) && level.lessThan(row.minStock);
  }).length;
  const sendable = centralLevels
    ? outItems.filter((row) =>
        new Prisma.Decimal(centralLevels.get(row.itemId) ?? 0).greaterThan(0),
      ).length
    : null;

  // Perkiraan habis.
  const averages = central
    ? await centralDailyOutflow(tx, warehouse.id, today, openedOn)
    : (await outletReady(tx, warehouse.id, today))
      ? await averageDailyUsage(tx, warehouse.id, today, undefined, {
          days: FORECAST_WINDOW_DAYS,
          minDays: FORECAST_MIN_DAYS,
        })
      : null;
  const forecastReady = averages !== null;
  const candidates = registered
    .filter((row) => levelOf(row.itemId).greaterThan(0))
    .map((row) => {
      const level = levelOf(row.itemId);
      const daily = averages ? (averages.get(row.itemId) ?? ZERO) : null;
      return {
        row: {
          itemId: row.itemId,
          name: row.item.name,
          unit: row.item.unit,
          stock: level.toString(),
          daily: daily?.toString() ?? null,
          daysLeft: daily?.greaterThan(0) ? level.div(daily).floor().toNumber() : null,
        },
        // Pembanding barang tanpa perkiraan: sisa dibanding stok minimum (tanpa stok minimum paling
        // belakang).
        ratio: row.minStock.greaterThan(0) ? level.div(row.minStock).toNumber() : Infinity,
      };
    });
  candidates.sort(
    (a, b) =>
      (a.row.daysLeft ?? Infinity) - (b.row.daysLeft ?? Infinity) ||
      a.ratio - b.ratio ||
      a.row.name.localeCompare(b.row.name, "id"),
  );

  return {
    ...base,
    opened: true,
    out: outItems.length,
    low,
    sendable,
    toBuy: outItems.length - (sendable ?? 0),
    forecastReady,
    runningOut: candidates.slice(0, RUNNING_OUT_ROWS).map((candidate) => candidate.row),
    movement: await summarizeMovement(tx, warehouse.id, today, openedOn, registered),
  };
}

// Hari rekap outlet dalam rentang perkiraan sudah cukup.
async function outletReady(tx: Tx, warehouseId: number, today: DateKey) {
  const start = daysBefore(today, FORECAST_WINDOW_DAYS);
  const days = await tx.countSession.count({
    where: {
      warehouseId,
      type: "daily",
      status: "completed",
      date: { gte: toDbDate(start), lte: toDbDate(previousDateKey(today)) },
    },
  });
  return days >= FORECAST_MIN_DAYS;
}

// Rata-rata kiriman keluar per hari dari Gudang Pusat selama FORECAST_WINDOW_DAYS hari sebelum hari
// ini, dihitung sejak stok awal. null bila harinya belum cukup.
async function centralDailyOutflow(tx: Tx, warehouseId: number, today: DateKey, openedOn: DateKey) {
  const windowStart = daysBefore(today, FORECAST_WINDOW_DAYS);
  const start = openedOn > windowStart ? openedOn : windowStart;
  const end = previousDateKey(today);
  const days = start > end ? 0 : dayCount(start, end);
  if (days < FORECAST_MIN_DAYS) return null;
  const rows = await tx.stockMovement.groupBy({
    by: ["itemId"],
    where: {
      warehouseId,
      type: { in: [...OUTFLOW_TYPES] },
      date: { gte: toDbDate(start), lte: toDbDate(end) },
    },
    _sum: { quantity: true },
  });
  const averages = new Map<number, Prisma.Decimal>();
  for (const row of rows) {
    const total = (row._sum.quantity ?? ZERO).neg();
    if (total.greaterThan(0)) averages.set(row.itemId, total.div(days).toDecimalPlaces(3));
  }
  return averages;
}

// Pergerakan bulan berjalan (tanggal 1 sampai hari ini) dibanding rentang tanggal yang sama bulan
// lalu. Jumlah barang tidak dijumlahkan antarbarang karena satuannya berbeda (kg, liter, pcs);
// yang dibandingkan adalah banyaknya barang yang keluar dan perubahan tiap barang.
async function summarizeMovement(
  tx: Tx,
  warehouseId: number,
  today: DateKey,
  openedOn: DateKey,
  registered: { itemId: number; item: { name: string } }[],
): Promise<WarehouseSummary["movement"]> {
  const previous = samePeriodLastMonth(today);
  const where = (gte: DateKey, lte: DateKey) => ({
    warehouseId,
    type: { in: [...OUTFLOW_TYPES] },
    date: { gte: toDbDate(gte), lte: toDbDate(lte) },
  });
  const [currentDays, previousTotals] = await Promise.all([
    tx.stockMovement.groupBy({
      by: ["itemId", "date"],
      where: where(monthStartKey(today), today),
      _sum: { quantity: true },
    }),
    tx.stockMovement.groupBy({
      by: ["itemId"],
      where: where(previous.from, previous.to),
      _sum: { quantity: true },
    }),
  ]);

  const current = new Map<number, { total: Prisma.Decimal; days: number }>();
  for (const row of currentDays) {
    const quantity = (row._sum.quantity ?? ZERO).neg();
    if (quantity.lessThanOrEqualTo(0)) continue;
    const entry = current.get(row.itemId) ?? { total: ZERO, days: 0 };
    current.set(row.itemId, { total: entry.total.add(quantity), days: entry.days + 1 });
  }
  const before = new Map(
    previousTotals
      .map((row) => [row.itemId, (row._sum.quantity ?? ZERO).neg()] as const)
      .filter(([, total]) => total.greaterThan(0)),
  );
  const comparable = openedOn <= previous.from;
  const nameOf = new Map(registered.map((row) => [row.itemId, row.item.name]));

  let mostFrequent: WarehouseSummary["movement"]["mostFrequent"] = null;
  let topRise: WarehouseSummary["movement"]["topRise"] = null;
  for (const [itemId, entry] of current) {
    const name = nameOf.get(itemId);
    if (!name) continue;
    if (
      !mostFrequent ||
      entry.days > mostFrequent.days ||
      (entry.days === mostFrequent.days && name.localeCompare(mostFrequent.name, "id") < 0)
    ) {
      mostFrequent = { itemId, name, days: entry.days };
    }
    const last = before.get(itemId);
    if (!comparable || !last || !entry.total.greaterThan(last)) continue;
    const percent = entry.total.sub(last).div(last).mul(100).round().toNumber();
    if (!topRise || percent > topRise.percent) topRise = { itemId, name, percent };
  }

  return {
    moving: [...current.keys()].filter((itemId) => nameOf.has(itemId)).length,
    previousMoving: comparable
      ? [...before.keys()].filter((itemId) => nameOf.has(itemId)).length
      : null,
    idle: registered.filter((row) => !current.has(row.itemId)).length,
    mostFrequent,
    topRise,
  };
}

// Kiriman yang belum diterima: yang sedang di jalan dan yang masih disiapkan, serta kiriman di
// jalan yang paling lama (sejak diberangkatkan).
async function summarizeShipments(tx: Tx, today: DateKey) {
  const [prepared, inTransit, oldest] = await Promise.all([
    tx.shipment.count({ where: { status: "prepared" } }),
    tx.shipment.count({ where: { status: "in_transit" } }),
    tx.shipment.findFirst({
      where: { status: "in_transit" },
      orderBy: [{ shippedAt: { sort: "asc", nulls: "last" } }, { date: "asc" }, { id: "asc" }],
      select: { id: true, date: true, shippedAt: true, toWarehouse: { select: { name: true } } },
    }),
  ]);
  if (!oldest) return { prepared, inTransit, oldest: null };
  const sentOn = oldest.shippedAt ? todayKey(oldest.shippedAt) : fromDbDate(oldest.date);
  return {
    prepared,
    inTransit,
    oldest: {
      id: oldest.id,
      to: oldest.toWarehouse.name,
      date: sentOn,
      // 0 bila berangkat hari ini.
      days: sentOn < today ? dayCount(sentOn, today) - 1 : 0,
    },
  };
}

function daysBefore(date: DateKey, count: number) {
  let key = date;
  for (let day = 0; day < count; day++) key = previousDateKey(key);
  return key;
}

// Banyaknya hari dari `from` sampai `to`, keduanya ikut dihitung.
function dayCount(from: DateKey, to: DateKey) {
  return Math.round((toDbDate(to).getTime() - toDbDate(from).getTime()) / 86_400_000) + 1;
}
