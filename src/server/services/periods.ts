import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import {
  computeProfitLossAll,
  earliestDataDate,
  type ProfitLossMonth,
} from "@/server/services/profit-loss";
import {
  fromDbDate,
  monthFromParam,
  monthStartKey,
  todayKey,
  toDbDate,
  type DateKey,
} from "@/server/time";

// Bulan dianggap terbuka bila belum ada baris periode atau statusnya "open".
export async function isMonthClosed(tx: Tx, dateKey: DateKey) {
  const period = await tx.period.findUnique({
    where: { month: toDbDate(monthStartKey(dateKey)) },
    select: { status: true },
  });
  return period?.status === "closed";
}

const previousMonth = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 2, 1));
  return date.toISOString().slice(0, 7);
};

// Akhiri bulan (spesifikasi KF-41, 5.10): mulai hari terakhir bulan itu (WIB), berurutan sejak
// bulan pertama yang punya data, konfirmasi dengan mengetik nama bulan, dan tidak bisa dibatalkan.
// Laporan final disimpan sebagai potret JSON di log perubahan.
export async function closeMonth(
  tx: Tx,
  user: UserContext,
  input: { month: string; confirmation: string },
) {
  assertSuperAdmin(user);
  const { month, from, to, label } = monthFromParam(input.month);
  if (input.confirmation.trim().toLowerCase() !== label.toLowerCase()) {
    throw new BusinessError("MONTH_CONFIRM_MISMATCH", `Ketik "${label}" untuk mengakhiri bulan.`);
  }
  if (todayKey() < to) throw new BusinessError("MONTH_NOT_ENDED");
  // Kunci tunggal untuk proses akhiri bulan.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(0, 0)`;
  if (await isMonthClosed(tx, from))
    throw new BusinessError("MONTH_CLOSED", `${label} sudah diakhiri.`);

  const first = await earliestDataDate(tx);
  if (first) {
    for (
      let check = previousMonth(month);
      check >= first.slice(0, 7);
      check = previousMonth(check)
    ) {
      if (!(await isMonthClosed(tx, `${check}-01`))) {
        throw new BusinessError("MONTH_ORDER", `Akhiri ${monthFromParam(check).label} dulu.`);
      }
    }
  }

  const report = await computeProfitLossAll(tx, user, month);
  const period = await tx.period.upsert({
    where: { month: toDbDate(from) },
    update: { status: "closed", closedById: user.userId, closedAt: new Date() },
    create: {
      month: toDbDate(from),
      status: "closed",
      closedById: user.userId,
      closedAt: new Date(),
    },
  });
  await writeAudit(tx, {
    tableName: "periods",
    recordId: period.id,
    action: "update",
    oldValues: { status: "open" },
    newValues: { status: "closed", month, report },
    userId: user.userId,
  });
  return report;
}

// Laporan final bulan yang sudah diakhiri (potret saat ditutup), atau null bila masih terbuka.
export async function getFinalReport(tx: Tx, user: UserContext, month: string) {
  assertSuperAdmin(user);
  const { from } = monthFromParam(month);
  const period = await tx.period.findUnique({
    where: { month: toDbDate(from) },
    include: { closedBy: { select: { name: true } } },
  });
  if (period?.status !== "closed") return null;
  const log = await tx.auditLog.findFirst({
    where: { tableName: "periods", recordId: String(period.id), action: "update" },
    orderBy: { id: "desc" },
  });
  const values = log?.newValues as { report?: ProfitLossMonth } | null;
  if (!values?.report) return null;
  return {
    report: values.report,
    closedAt: period.closedAt?.toISOString() ?? null,
    closedBy: period.closedBy?.name ?? null,
  };
}

// Daftar bulan untuk halaman laporan: terbuka/ditutup.
export async function listPeriods(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const rows = await tx.period.findMany({ orderBy: { month: "desc" } });
  return rows.map((row) => ({ month: fromDbDate(row.month).slice(0, 7), status: row.status }));
}
