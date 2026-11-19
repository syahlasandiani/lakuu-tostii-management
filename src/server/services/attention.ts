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
      date: DateKey;
      // Laporan kemarin yang belum dikirim.
      missing: ("count" | "revenue")[];
    }
  | { kind: "open_attendance"; employeeId: number; name: string; date: DateKey }
  // Kiriman sebelum hari ini yang belum ditekan Diterima oleh outlet.
  | { kind: "shipment_pending"; shipmentId: number; outletName: string; date: DateKey }
  // Barang kiriman yang diterima kurang dan belum diputuskan (kembali ke Pusat atau hilang).
  | { kind: "shipment_shortfall"; shipmentId: number; outletName: string; date: DateKey };

// Hal yang perlu ditindaklanjuti Super Admin (Dashboard dan lonceng notifikasi): laporan outlet
// kemarin yang belum dikirim (bukan libur), absen yang belum ditutup sebelum hari ini, kiriman yang
// belum diterima outlet sejak sebelum hari ini, dan selisih kiriman yang belum diputuskan.
export async function getAttentionItems(
  tx: Tx,
  user: UserContext,
  today: DateKey,
): Promise<AttentionItem[]> {
  assertSuperAdmin(user);
  const yesterday = previousDateKey(today);
  const date = toDbDate(yesterday);
  const [outlets, sessions, revenues, attendances, pending, short] = await Promise.all([
    tx.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
    tx.countSession.findMany({
      where: { type: "daily", date },
      select: { warehouseId: true, status: true },
    }),
    tx.dailyRevenue.findMany({ where: { date }, select: { warehouseId: true } }),
    tx.attendance.findMany({
      where: { checkOutAt: null, date: { lt: toDbDate(today) } },
      orderBy: { date: "desc" },
      take: 20,
      select: { date: true, employee: { select: { id: true, name: true } } },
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

  const late = outlets.flatMap((outlet): AttentionItem[] => {
    const session = sessions.find((row) => row.warehouseId === outlet.id);
    if (session?.status === "holiday") return [];
    const missing: ("count" | "revenue")[] = [];
    if (!session) missing.push("count");
    if (!revenues.some((row) => row.warehouseId === outlet.id)) missing.push("revenue");
    return missing.length === 0
      ? []
      : [
          {
            kind: "late_report",
            outletId: outlet.id,
            outletName: outlet.name,
            date: yesterday,
            missing,
          },
        ];
  });
  const open = attendances.map((row): AttentionItem => ({
    kind: "open_attendance",
    employeeId: row.employee.id,
    name: row.employee.name,
    date: fromDbDate(row.date),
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
  return [...late, ...shipments, ...open];
}
