import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { Prisma } from "@/generated/prisma/client";
import { requestNumber, shipmentNumber } from "@/lib/shipment-number";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { getExpiryAlerts, type ExpiryAlert } from "@/server/services/expiry";
import { countCentralLowStock } from "@/server/services/central-low-stock";
import { averageDailyUsage } from "@/server/services/usage-stats";
import { isUnusualUsage } from "@/lib/usage-alert";
import { missedYesterdayReport } from "@/server/services/counts";
import { getStockLevels } from "@/server/services/stock";
import {
  clockKey,
  fromDbDate,
  previousDateKey,
  toDbDate,
  todayKey,
  type DateKey,
} from "@/server/time";

// Batas notifikasi (keputusan 3 Desember 2026, dikonfirmasi client 6 Desember 2026): pengingat
// Cek Stok mulai pukul 21.00, dan kabar permintaan ditolak atau kiriman dibatalkan tampil selama 3
// hari. Opname Pusat BULANAN (client, 6 Desember 2026): diingatkan mulai tanggal 25 bila
// bulan itu belum ada opname, supaya opname dilakukan sebelum bulan diakhiri.
export const STOCKTAKE_REMINDER_DAY = 25;
export const COUNT_REMINDER_CLOCK = "21:00";
// Pengingat kiriman yang belum ditekan Diterima (keputusan 18 Desember 2026, asumsi yang perlu
// dikonfirmasi client): mulai pukul 08.00 pagi sesudah hari barang dikirim, karena barang yang
// dikirim kemarin seharusnya sudah sampai dan diperiksa.
export const RECEIVE_REMINDER_CLOCK = "08:00";
const NEWS_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export type AttentionItem =
  | {
      kind: "late_report";
      outletId: number;
      outletName: string;
      // Rekap stok kemarin yang belum dikirim.
      date: DateKey;
    }
  // Kiriman yang dikirim sebelum hari ini dan belum ditekan Diterima (mulai pukul 08.00).
  | { kind: "shipment_pending"; shipmentId: number; outletName: string; date: DateKey }
  // Kiriman bertanggal sebelum hari ini yang masih disiapkan di Pusat (belum ditekan Kirim).
  | { kind: "shipment_unsent"; shipmentId: number; outletName: string; date: DateKey }
  // Barang kiriman yang diterima kurang dan belum diputuskan (kembali ke Pusat atau hilang).
  | { kind: "shipment_shortfall"; shipmentId: number; outletName: string; date: DateKey }
  // Permintaan stok dari outlet yang belum disetujui atau ditolak.
  | { kind: "stock_request"; requestId: number; outletName: string; itemCount: number }
  // Untuk admin outlet: kiriman ke outletnya yang sudah dikirim dan belum ditekan Diterima. late:
  // dikirim sebelum hari ini dan sudah lewat pukul 08.00 (pengingat).
  | {
      kind: "incoming_shipment";
      shipmentId: number;
      number: string;
      date: DateKey;
      late: boolean;
    }
  // Untuk admin outlet: rekap stok kemarin outletnya yang belum dikirim (bukan libur).
  | { kind: "own_late_report"; date: DateKey }
  // Barang Gudang Pusat di bawah stok minimum (daftar belanja).
  | { kind: "shopping_needed"; itemCount: number; warehouseId: number }
  // Rekap outlet beberapa hari terakhir dengan pemakaian jauh di atas rata-rata 7 hari (Tahap 3 #11).
  | {
      kind: "unusual_usage";
      outletId: number;
      outletName: string;
      date: DateKey;
      items: { name: string; unit: string; usage: string; average: string }[];
    }
  // Perkiraan sisa pembelian (FIFO) yang kedaluwarsa dalam 7 hari atau sudah lewat (Tahap 2 #10).
  | ({ kind: "expiry" } & ExpiryAlert)
  // Opname Pusat terakhir (atau stok awal) sudah lewat dari batas hari.
  | { kind: "stocktake_due"; month: string; last: DateKey | null }
  // Untuk admin outlet: Cek Stok hari ini belum dikirim setelah jam pengingat.
  | { kind: "own_today_report"; date: DateKey }
  // Untuk admin outlet: barang di bawah stok minimum yang belum diminta dan belum dalam kiriman.
  | { kind: "own_low_stock"; itemCount: number }
  // Untuk admin outlet: permintaan yang ditolak Super Admin dalam beberapa hari terakhir.
  | { kind: "request_rejected"; requestId: number; number: string; reason: string | null }
  // Untuk admin outlet: kiriman ke outletnya yang dibatalkan dalam beberapa hari terakhir.
  | { kind: "shipment_cancelled"; shipmentId: number; number: string; reason: string | null }
  // Kabar admin outlet (keputusan 18 Desember 2026): kiriman disiapkan di Pusat (bukan dari
  // permintaan), permintaan disetujui, dan rekap stok yang dikoreksi Super Admin.
  | { kind: "shipment_prepared"; shipmentId: number; number: string; date: DateKey }
  | { kind: "request_approved"; requestId: number; number: string; shipment: string | null }
  | { kind: "count_corrected"; date: DateKey; itemCount: number; reason: string | null }
  // Kabar Super Admin (keputusan 18 Desember 2026): kiriman diterima outlet dan rekap stok masuk.
  | {
      kind: "shipment_received";
      shipmentId: number;
      number: string;
      outletName: string;
      short: boolean;
    }
  | { kind: "report_in"; outletId: number; outletName: string; date: DateKey };

// Hari kirim sebuah kiriman: waktu menekan Kirim, atau tanggal kirim untuk kiriman lama.
function sentDay(row: { shippedAt: Date | null; date: Date }) {
  return row.shippedAt ? todayKey(row.shippedAt) : fromDbDate(row.date);
}

// Kiriman yang perlu diingatkan: dikirim sebelum hari ini dan sekarang sudah lewat pukul 08.00.
function receiveOverdue(row: { shippedAt: Date | null; date: Date }, today: DateKey, now: Date) {
  return sentDay(row) < today && clockKey(now) >= RECEIVE_REMINDER_CLOCK;
}

// Hal yang perlu ditindaklanjuti Super Admin (Dashboard dan lonceng notifikasi): rekap stok outlet
// kemarin yang belum dikirim (bukan libur), kiriman yang belum diterima outlet sejak sebelum hari
// ini, selisih kiriman yang belum diputuskan, dan permintaan stok outlet yang menunggu.
export async function getAttentionItems(
  tx: Tx,
  user: UserContext,
  today: DateKey,
  now: Date = new Date(),
): Promise<AttentionItem[]> {
  assertSuperAdmin(user);
  const yesterday = previousDateKey(today);
  const date = toDbDate(yesterday);
  const [outlets, sessions, pending, short, requests, unsent] = await Promise.all([
    tx.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    tx.countSession.findMany({
      where: { type: "daily", date },
      select: { warehouseId: true },
    }),
    tx.shipment.findMany({
      where: { status: "in_transit", date: { lte: toDbDate(today) } },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      take: 50,
      select: { id: true, date: true, shippedAt: true, toWarehouse: { select: { name: true } } },
    }),
    tx.shipment.findMany({
      where: {
        status: "received",
        items: {
          some: {
            shortfallAction: null,
            receivedQuantity: { not: null },
            quantity: { gt: tx.shipmentItem.fields.receivedQuantity },
          },
        },
      },
      orderBy: { date: "asc" },
      take: 20,
      select: { id: true, date: true, toWarehouse: { select: { name: true } } },
    }),
    tx.stockRequest.findMany({
      where: { status: "pending" },
      orderBy: { id: "asc" },
      take: 20,
      select: {
        id: true,
        warehouse: { select: { name: true } },
        _count: { select: { items: true } },
      },
    }),
    tx.shipment.findMany({
      where: { status: "prepared", date: { lt: toDbDate(today) } },
      orderBy: { date: "asc" },
      take: 20,
      select: { id: true, date: true, toWarehouse: { select: { name: true } } },
    }),
  ]);

  // Sesi libur juga dihitung: outlet yang libur tidak perlu mengirim rekap.
  const late = outlets
    .filter((outlet) => !sessions.some((row) => row.warehouseId === outlet.id))
    .map((outlet): AttentionItem => ({
      kind: "late_report",
      outletId: outlet.id,
      outletName: outlet.name,
      date: yesterday,
    }));
  const shipments = [
    ...short.map((row): AttentionItem => ({
      kind: "shipment_shortfall",
      shipmentId: row.id,
      outletName: row.toWarehouse.name,
      date: fromDbDate(row.date),
    })),
    ...unsent.map((row): AttentionItem => ({
      kind: "shipment_unsent",
      shipmentId: row.id,
      outletName: row.toWarehouse.name,
      date: fromDbDate(row.date),
    })),
    ...pending
      .filter((row) => receiveOverdue(row, today, now))
      .slice(0, 20)
      .map((row): AttentionItem => ({
        kind: "shipment_pending",
        shipmentId: row.id,
        outletName: row.toWarehouse.name,
        date: sentDay(row),
      })),
  ];
  const asked = requests.map((row): AttentionItem => ({
    kind: "stock_request",
    requestId: row.id,
    outletName: row.warehouse.name,
    itemCount: row._count.items,
  }));
  const expiring = (await getExpiryAlerts(tx, today)).map((alert): AttentionItem => ({
    kind: "expiry",
    ...alert,
  }));
  return [
    ...late,
    ...expiring,
    ...asked,
    ...shipments,
    ...(await centralAttention(tx, today)),
    ...(await usageNews(tx, now)),
    ...(await superNews(tx, today, now, new Set(short.map((row) => row.id)))),
  ];
}

// Kabar Super Admin (keputusan 18 Desember 2026): kiriman yang diterima outlet dan rekap stok yang
// masuk. Kiriman yang diterima kurang dan selisihnya belum diputuskan sudah tampil sebagai hal yang
// perlu ditindaklanjuti, jadi tidak diulang di sini.
async function superNews(
  tx: Tx,
  today: DateKey,
  now: Date,
  undecided: Set<number>,
): Promise<AttentionItem[]> {
  const recent = new Date(now.getTime() - NEWS_DAYS * DAY_MS);
  const [received, reports] = await Promise.all([
    tx.shipment.findMany({
      where: { status: "received", receivedAt: { gte: recent } },
      orderBy: { receivedAt: "desc" },
      take: 10,
      select: {
        id: true,
        createdAt: true,
        toWarehouse: { select: { name: true } },
        items: { select: { quantity: true, receivedQuantity: true } },
      },
    }),
    // Rekap hari ini dan kemarin yang sudah dikirim (bukan libur).
    tx.countSession.findMany({
      where: {
        type: "daily",
        status: "completed",
        date: { gte: toDbDate(previousDateKey(today)), lte: toDbDate(today) },
      },
      orderBy: [{ date: "desc" }, { completedAt: "desc" }],
      take: 10,
      select: { date: true, warehouseId: true, warehouse: { select: { name: true } } },
    }),
  ]);
  return [
    ...received
      .filter((row) => !undecided.has(row.id))
      .map((row): AttentionItem => ({
        kind: "shipment_received",
        shipmentId: row.id,
        number: shipmentNumber(row.id, row.createdAt),
        outletName: row.toWarehouse.name,
        short: row.items.some(
          (line) => line.receivedQuantity !== null && line.receivedQuantity.lessThan(line.quantity),
        ),
      })),
    ...reports.map((row): AttentionItem => ({
      kind: "report_in",
      outletId: row.warehouseId,
      outletName: row.warehouse.name,
      date: fromDbDate(row.date),
    })),
  ];
}

// Kabar pemakaian tidak wajar: rekap harian yang dikirim dalam NEWS_DAYS hari terakhir (menurut
// waktu kirim) dengan barang yang pemakaiannya melewati ambang. Admin outlet sudah diperingatkan
// saat mengirim; Super Admin diberi tahu supaya bisa memeriksa atau mengoreksi rekapnya.
async function usageNews(tx: Tx, now: Date): Promise<AttentionItem[]> {
  const sessions = await tx.countSession.findMany({
    where: {
      type: "daily",
      status: "completed",
      completedAt: { gte: new Date(now.getTime() - NEWS_DAYS * DAY_MS) },
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: 30,
    select: { date: true, warehouseId: true, warehouse: { select: { name: true } } },
  });
  const items: AttentionItem[] = [];
  for (const session of sessions) {
    const usage = await tx.stockMovement.findMany({
      where: { warehouseId: session.warehouseId, date: session.date, type: "usage" },
      select: { itemId: true, quantity: true, item: { select: { name: true, unit: true } } },
    });
    if (usage.length === 0) continue;
    const date = fromDbDate(session.date);
    const averages = await averageDailyUsage(
      tx,
      session.warehouseId,
      date,
      usage.map((row) => row.itemId),
    );
    const unusual = usage.flatMap((row) => {
      const used = row.quantity.neg();
      const average = averages.get(row.itemId);
      return isUnusualUsage(used.toNumber(), average?.toNumber())
        ? [
            {
              name: row.item.name,
              unit: row.item.unit,
              usage: used.toString(),
              average: average!.toString(),
            },
          ]
        : [];
    });
    if (unusual.length === 0) continue;
    items.push({
      kind: "unusual_usage",
      outletId: session.warehouseId,
      outletName: session.warehouse.name,
      date,
      items: unusual,
    });
  }
  return items;
}

// Gudang Pusat: daftar belanja dan opname yang sudah waktunya.
async function centralAttention(tx: Tx, today: DateKey): Promise<AttentionItem[]> {
  const items: AttentionItem[] = [];
  const low = await countCentralLowStock(tx, today);
  if (low.count > 0) {
    items.push({ kind: "shopping_needed", itemCount: low.count, warehouseId: low.warehouseId });
  }
  if (Number(today.slice(8)) < STOCKTAKE_REMINDER_DAY) return items;
  const todayDate = toDbDate(today);
  const [opening, lastStocktake] = await Promise.all([
    tx.countSession.findFirst({
      where: { type: "opening", warehouse: { type: "central" }, date: { lte: todayDate } },
      select: { date: true },
    }),
    tx.countSession.findFirst({
      where: { type: "stocktake", date: { lte: todayDate } },
      orderBy: { date: "desc" },
      select: { date: true },
    }),
  ]);
  // Sebelum stok awal Pusat tercatat, belum ada yang bisa diopname.
  if (!opening) return items;
  const last = lastStocktake ? fromDbDate(lastStocktake.date) : null;
  const month = today.slice(0, 7);
  if (!last || last.slice(0, 7) !== month) items.push({ kind: "stocktake_due", month, last });
  return items;
}

// Lonceng admin outlet: hal di outletnya sendiri yang perlu ditindaklanjuti (kiriman yang belum
// diterima dan rekap stok kemarin yang belum dikirim, sama dengan kartu tugas di Dashboard outlet),
// ditambah pengingat dan kabar dari outletExtras. Kabar dipisahkan di lonceng (toBellItems).
export async function getOutletAttentionItems(
  tx: Tx,
  user: UserContext,
  today: DateKey,
  now: Date = new Date(),
): Promise<AttentionItem[]> {
  if (user.role !== "outlet_admin" || !user.warehouseId) throw new BusinessError("UNAUTHORIZED");
  const warehouseId = user.warehouseId;
  const [shipments, missed] = await Promise.all([
    tx.shipment.findMany({
      where: { toWarehouseId: warehouseId, status: "in_transit" },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      take: 20,
      select: { id: true, date: true, shippedAt: true, createdAt: true },
    }),
    missedYesterdayReport(tx, warehouseId, today),
  ]);
  return [
    ...(missed ? [{ kind: "own_late_report" as const, date: missed }] : []),
    ...shipments.map((row): AttentionItem => ({
      kind: "incoming_shipment",
      shipmentId: row.id,
      number: shipmentNumber(row.id, row.createdAt),
      date: sentDay(row),
      late: receiveOverdue(row, today, now),
    })),
    ...(await outletExtras(tx, warehouseId, today, now)),
  ];
}

// Notifikasi tambahan admin outlet (keputusan 3 Desember 2026): pengingat Cek Stok malam, stok di
// bawah minimum, dan kabar permintaan ditolak atau kiriman dibatalkan. Semuanya hilang sendiri
// begitu urusannya selesai atau lewat beberapa hari.
async function outletExtras(
  tx: Tx,
  warehouseId: number,
  today: DateKey,
  now: Date,
): Promise<AttentionItem[]> {
  const items: AttentionItem[] = [];
  const recent = new Date(now.getTime() - NEWS_DAYS * DAY_MS);

  if (clockKey(now) >= COUNT_REMINDER_CLOCK) {
    const todaySession = await tx.countSession.findUnique({
      where: { date_warehouseId_type: { date: toDbDate(today), warehouseId, type: "daily" } },
      select: { id: true },
    });
    if (!todaySession) items.push({ kind: "own_today_report", date: today });
  }

  const [registered, levels, requested, coming] = await Promise.all([
    tx.warehouseItem.findMany({
      where: { warehouseId, item: { status: "active" }, minStock: { gt: 0 } },
      select: { itemId: true, minStock: true },
    }),
    getStockLevels(tx, warehouseId, today),
    tx.stockRequestItem.findMany({
      where: { request: { warehouseId, status: "pending" } },
      select: { itemId: true },
    }),
    tx.shipmentItem.findMany({
      where: {
        shipment: { toWarehouseId: warehouseId, status: { in: ["prepared", "in_transit"] } },
      },
      select: { itemId: true },
    }),
  ]);
  // Barang yang sudah diminta atau sedang dikirim tidak diingatkan lagi.
  const handled = new Set([...requested, ...coming].map((row) => row.itemId));
  const low = registered.filter(
    (row) =>
      !handled.has(row.itemId) &&
      new Prisma.Decimal(levels.get(row.itemId) ?? 0).lessThan(row.minStock),
  ).length;
  if (low > 0) items.push({ kind: "own_low_stock", itemCount: low });

  const [rejected, cancelled] = await Promise.all([
    tx.stockRequest.findMany({
      where: { warehouseId, status: "rejected", decidedAt: { gte: recent } },
      orderBy: { decidedAt: "desc" },
      take: 10,
      select: { id: true, createdAt: true, decisionNote: true },
    }),
    tx.shipment.findMany({
      where: { toWarehouseId: warehouseId, status: "cancelled", cancelledAt: { gte: recent } },
      orderBy: { cancelledAt: "desc" },
      take: 10,
      select: { id: true, createdAt: true, cancelReason: true },
    }),
  ]);
  for (const row of rejected) {
    items.push({
      kind: "request_rejected",
      requestId: row.id,
      number: requestNumber(row.id, row.createdAt),
      reason: row.decisionNote,
    });
  }
  for (const row of cancelled) {
    items.push({
      kind: "shipment_cancelled",
      shipmentId: row.id,
      number: shipmentNumber(row.id, row.createdAt),
      reason: row.cancelReason,
    });
  }

  // Kabar tambahan (keputusan 18 Desember 2026). Kiriman dari permintaan tidak diberitakan dua kali:
  // kabar "permintaan disetujui" sudah menyebut nomor kirimannya.
  const [prepared, approved, corrected] = await Promise.all([
    tx.shipment.findMany({
      where: { toWarehouseId: warehouseId, status: "prepared", request: null },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      take: 10,
      select: { id: true, date: true, createdAt: true },
    }),
    tx.stockRequest.findMany({
      where: { warehouseId, status: "approved", decidedAt: { gte: recent } },
      orderBy: { decidedAt: "desc" },
      take: 10,
      select: {
        id: true,
        createdAt: true,
        shipment: { select: { id: true, createdAt: true } },
      },
    }),
    // Koreksi rekap oleh Super Admin, supaya admin outlet tahu angkanya diubah dan alasannya.
    tx.auditLog.findMany({
      where: {
        tableName: "stock_counts",
        action: "update",
        warehouseId,
        changedAt: { gte: recent },
        changedBy: { role: "super_admin" },
      },
      orderBy: { changedAt: "desc" },
      take: 10,
      select: { recordId: true, newValues: true, reason: true },
    }),
  ]);
  for (const row of prepared) {
    items.push({
      kind: "shipment_prepared",
      shipmentId: row.id,
      number: shipmentNumber(row.id, row.createdAt),
      date: fromDbDate(row.date),
    });
  }
  for (const row of approved) {
    items.push({
      kind: "request_approved",
      requestId: row.id,
      number: requestNumber(row.id, row.createdAt),
      shipment: row.shipment ? shipmentNumber(row.shipment.id, row.shipment.createdAt) : null,
    });
  }
  for (const row of corrected) {
    const entries = (row.newValues as { entries?: unknown[] } | null)?.entries;
    items.push({
      kind: "count_corrected",
      date: row.recordId.split(":")[1] as DateKey,
      itemCount: Array.isArray(entries) ? entries.length : 0,
      reason: row.reason,
    });
  }
  return items;
}
