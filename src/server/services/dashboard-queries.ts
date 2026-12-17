import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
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

// Angka kontainer dan pilihan lokasi, untuk semua gudang.
export type WarehouseSummary = {
  id: number;
  name: string;
  central: boolean;
  // Usaha outlet ("Lakuu", "Tostii"), untuk warna kontainernya; null untuk Pusat.
  business: string | null;
  // Gudang yang belum punya stok awal belum dihitung (semua angka 0).
  opened: boolean;
  // Habis: sisa 0 atau kurang. Menipis: masih ada tapi di bawah stok minimum.
  out: number;
  low: number;
  // Barang habis di outlet yang stoknya masih ada di Pusat (bisa dikirim) dan yang tidak (harus
  // dibeli). Di Pusat semua barang habis harus dibeli, jadi sendable null.
  sendable: number | null;
  toBuy: number;
};

export type Movement = {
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

// Rincian satu lokasi yang dipilih: barang segera habis dan pergerakan bulan ini. Hanya dihitung
// untuk lokasi itu supaya Dashboard tetap cepat walau gudangnya banyak.
export type WarehouseDetail = {
  id: number;
  name: string;
  opened: boolean;
  forecastReady: boolean;
  runningOut: RunningOutRow[];
  movement: Movement | null;
};

type Registration = {
  warehouseId: number;
  itemId: number;
  minStock: Prisma.Decimal;
  item: { name: string; unit: string };
};

const ZERO = new Prisma.Decimal(0);

export async function getDashboard(
  tx: Tx,
  user: UserContext,
  today: DateKey,
  selectedWarehouseId?: number,
) {
  assertSuperAdmin(user);
  const warehouses = await tx.warehouse.findMany({
    orderBy: [{ type: "asc" }, { name: "asc" }],
    select: { id: true, name: true, type: true, business: { select: { name: true } } },
  });
  const outlets = warehouses.filter((warehouse) => warehouse.type === "outlet");

  const [reported, levelRows, registrations, openings] = await Promise.all([
    // Rekap stok hari ini per outlet, untuk bilah kemajuan (libur dihitung masuk).
    tx.countSession.count({
      where: {
        type: "daily",
        date: toDbDate(today),
        warehouseId: { in: outlets.map((row) => row.id) },
      },
    }),
    // Stok semua gudang sekaligus: jumlah mutasi sampai hari ini.
    tx.stockMovement.groupBy({
      by: ["warehouseId", "itemId"],
      where: { date: { lte: toDbDate(today) } },
      _sum: { quantity: true },
    }),
    tx.warehouseItem.findMany({
      where: { item: { status: "active" } },
      select: {
        warehouseId: true,
        itemId: true,
        minStock: true,
        item: { select: { name: true, unit: true } },
      },
      orderBy: { item: { name: "asc" } },
    }),
    tx.countSession.groupBy({
      by: ["warehouseId"],
      where: { type: "opening" },
      _min: { date: true },
    }),
  ]);
  const levels = new Map(
    levelRows.map((row) => [`${row.warehouseId}:${row.itemId}`, row._sum.quantity ?? ZERO]),
  );
  const levelOf = (warehouseId: number, itemId: number) =>
    levels.get(`${warehouseId}:${itemId}`) ?? ZERO;
  const openedOn = new Map(
    openings.flatMap((row) =>
      row._min.date ? [[row.warehouseId, fromDbDate(row._min.date)]] : [],
    ),
  );
  const centralId = warehouses.find((warehouse) => warehouse.type === "central")?.id;

  const stock: WarehouseSummary[] = warehouses.map((warehouse) => {
    const central = warehouse.type === "central";
    const base = {
      id: warehouse.id,
      name: warehouse.name,
      central,
      business: warehouse.business?.name ?? null,
    };
    if (!openedOn.has(warehouse.id)) {
      return { ...base, opened: false, out: 0, low: 0, sendable: central ? null : 0, toBuy: 0 };
    }
    const registered = registrations.filter((row) => row.warehouseId === warehouse.id);
    const outItems = registered.filter((row) =>
      levelOf(warehouse.id, row.itemId).lessThanOrEqualTo(0),
    );
    const low = registered.filter((row) => {
      const level = levelOf(warehouse.id, row.itemId);
      return level.greaterThan(0) && level.lessThan(row.minStock);
    }).length;
    const sendable =
      central || centralId === undefined
        ? null
        : outItems.filter((row) => levelOf(centralId, row.itemId).greaterThan(0)).length;
    return {
      ...base,
      opened: true,
      out: outItems.length,
      low,
      sendable,
      toBuy: outItems.length - (sendable ?? 0),
    };
  });

  const active =
    warehouses.find((warehouse) => warehouse.id === selectedWarehouseId) ?? warehouses[0];
  const detail = active
    ? await detailOf(
        tx,
        active,
        today,
        openedOn.get(active.id) ?? null,
        registrations.filter((row) => row.warehouseId === active.id),
        (itemId) => levelOf(active.id, itemId),
      )
    : null;

  return {
    reports: { done: reported, total: outlets.length },
    stock,
    detail,
    shipments: await summarizeShipments(tx, today),
  };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;

async function detailOf(
  tx: Tx,
  warehouse: { id: number; name: string; type: "central" | "outlet" },
  today: DateKey,
  openedOn: DateKey | null,
  registered: Registration[],
  levelOf: (itemId: number) => Prisma.Decimal,
): Promise<WarehouseDetail> {
  const base = { id: warehouse.id, name: warehouse.name };
  if (!openedOn) {
    return { ...base, opened: false, forecastReady: false, runningOut: [], movement: null };
  }

  // Perkiraan habis.
  const averages =
    warehouse.type === "central"
      ? await centralDailyOutflow(tx, warehouse.id, today, openedOn)
      : (await outletReady(tx, warehouse.id, today))
        ? await averageDailyUsage(tx, warehouse.id, today, undefined, {
            days: FORECAST_WINDOW_DAYS,
            minDays: FORECAST_MIN_DAYS,
          })
        : null;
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
    forecastReady: averages !== null,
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
): Promise<Movement> {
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

  let mostFrequent: Movement["mostFrequent"] = null;
  let topRise: Movement["topRise"] = null;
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
