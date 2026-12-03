import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { shipmentNumber } from "@/lib/shipment-number";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { fromDbDate, previousDateKey, toDbDate, type DateKey } from "@/server/time";

export type AttentionItem =
  | {
      kind: "late_report";
      outletId: number;
      outletName: string;
      // Rekap stok kemarin yang belum dikirim.
      date: DateKey;
    }
  // Kiriman sebelum hari ini yang belum ditekan Diterima oleh outlet.
  | { kind: "shipment_pending"; shipmentId: number; outletName: string; date: DateKey }
  // Barang kiriman yang diterima kurang dan belum diputuskan (kembali ke Pusat atau hilang).
  | { kind: "shipment_shortfall"; shipmentId: number; outletName: string; date: DateKey }
  // Permintaan stok dari outlet yang belum disetujui atau ditolak.
  | { kind: "stock_request"; requestId: number; outletName: string; itemCount: number }
  // Untuk admin outlet: kiriman ke outletnya yang belum ditekan Diterima.
  | { kind: "incoming_shipment"; shipmentId: number; number: string; date: DateKey }
  // Untuk admin outlet: rekap stok kemarin outletnya yang belum dikirim (bukan libur).
  | { kind: "own_late_report"; date: DateKey };

// Hal yang perlu ditindaklanjuti Super Admin (Dashboard dan lonceng notifikasi): rekap stok outlet
// kemarin yang belum dikirim (bukan libur), kiriman yang belum diterima outlet sejak sebelum hari
// ini, selisih kiriman yang belum diputuskan, dan permintaan stok outlet yang menunggu.
export async function getAttentionItems(
  tx: Tx,
  user: UserContext,
  today: DateKey,
): Promise<AttentionItem[]> {
  assertSuperAdmin(user);
  const yesterday = previousDateKey(today);
  const date = toDbDate(yesterday);
  const [outlets, sessions, pending, short, requests] = await Promise.all([
    tx.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
    tx.countSession.findMany({
      where: { type: "daily", date },
      select: { warehouseId: true },
    }),
    tx.shipment.findMany({
      where: { status: "in_transit", date: { lt: toDbDate(today) } },
      orderBy: { date: "asc" },
      take: 20,
      select: { id: true, date: true, toWarehouse: { select: { name: true } } },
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
    ...pending.map((row): AttentionItem => ({
      kind: "shipment_pending",
      shipmentId: row.id,
      outletName: row.toWarehouse.name,
      date: fromDbDate(row.date),
    })),
  ];
  const asked = requests.map((row): AttentionItem => ({
    kind: "stock_request",
    requestId: row.id,
    outletName: row.warehouse.name,
    itemCount: row._count.items,
  }));
  return [...late, ...asked, ...shipments];
}

// Lonceng admin outlet: hal di outletnya sendiri yang perlu ditindaklanjuti, sama dengan kartu tugas
// di Dashboard outlet: kiriman yang belum diterima dan rekap stok kemarin yang belum dikirim.
export async function getOutletAttentionItems(
  tx: Tx,
  user: UserContext,
  today: DateKey,
): Promise<AttentionItem[]> {
  if (user.role !== "outlet_admin" || !user.warehouseId) throw new BusinessError("UNAUTHORIZED");
  const warehouseId = user.warehouseId;
  const yesterday = previousDateKey(today);
  const [shipments, yesterdaySession] = await Promise.all([
    tx.shipment.findMany({
      where: { toWarehouseId: warehouseId, status: "in_transit" },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      take: 20,
      select: { id: true, date: true, createdAt: true },
    }),
    tx.countSession.findUnique({
      where: {
        date_warehouseId_type: { date: toDbDate(yesterday), warehouseId, type: "daily" },
      },
      select: { id: true },
    }),
  ]);
  return [
    ...(yesterdaySession ? [] : [{ kind: "own_late_report" as const, date: yesterday }]),
    ...shipments.map((row): AttentionItem => ({
      kind: "incoming_shipment",
      shipmentId: row.id,
      number: shipmentNumber(row.id, row.createdAt),
      date: fromDbDate(row.date),
    })),
  ];
}
