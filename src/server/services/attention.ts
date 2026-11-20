import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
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
  | { kind: "shipment_shortfall"; shipmentId: number; outletName: string; date: DateKey };

// Hal yang perlu ditindaklanjuti Super Admin (Dashboard dan lonceng notifikasi): rekap stok outlet
// kemarin yang belum dikirim (bukan libur), kiriman yang belum diterima outlet sejak sebelum hari
// ini, dan selisih kiriman yang belum diputuskan.
export async function getAttentionItems(
  tx: Tx,
  user: UserContext,
  today: DateKey,
): Promise<AttentionItem[]> {
  assertSuperAdmin(user);
  const yesterday = previousDateKey(today);
  const date = toDbDate(yesterday);
  const [outlets, sessions, pending, short] = await Promise.all([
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
  return [...late, ...shipments];
}
