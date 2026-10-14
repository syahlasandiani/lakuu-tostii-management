import "server-only";

import type { Tx } from "@/server/db";
import { monthStartKey, toDbDate, type DateKey } from "@/server/time";

// Bulan dianggap terbuka bila belum ada baris periode atau statusnya "open".
export async function isMonthClosed(tx: Tx, dateKey: DateKey) {
  const period = await tx.period.findUnique({
    where: { month: toDbDate(monthStartKey(dateKey)) },
    select: { status: true },
  });
  return period?.status === "closed";
}
