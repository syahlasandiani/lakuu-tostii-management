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
  | { kind: "open_attendance"; employeeId: number; name: string; date: DateKey };

// Hal yang perlu ditindaklanjuti Super Admin (Dashboard dan lonceng notifikasi): laporan outlet
// kemarin yang belum dikirim (bukan libur) dan absen yang belum ditutup sebelum hari ini.
export async function getAttentionItems(
  tx: Tx,
  user: UserContext,
  today: DateKey,
): Promise<AttentionItem[]> {
  assertSuperAdmin(user);
  const yesterday = previousDateKey(today);
  const date = toDbDate(yesterday);
  const [outlets, sessions, revenues, attendances] = await Promise.all([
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
  return [...late, ...open];
}
