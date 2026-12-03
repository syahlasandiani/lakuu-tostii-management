import "server-only";

import { formatDateKey } from "@/lib/format";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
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

// Data stok yang dikunci saat bulan diakhiri: mutasi, rekap (termasuk hari libur), pembelian, dan
// pengiriman.
async function monthHasData(tx: Tx, from: DateKey, to: DateKey) {
  const where = { date: { gte: toDbDate(from), lte: toDbDate(to) } };
  const counts = [
    await tx.stockMovement.count({ where, take: 1 }),
    await tx.countSession.count({ where, take: 1 }),
    await tx.purchase.count({ where, take: 1 }),
    await tx.shipment.count({ where, take: 1 }),
  ];
  return counts.some((count) => count > 0);
}

async function earliestDataDate(tx: Tx) {
  const select = { date: true } as const;
  const orderBy = { date: "asc" } as const;
  const candidates = [
    await tx.stockMovement.findFirst({ orderBy, select }),
    await tx.countSession.findFirst({ orderBy, select }),
    await tx.purchase.findFirst({ orderBy, select }),
    await tx.shipment.findFirst({ orderBy, select }),
  ];
  const dates = candidates.flatMap((row) => (row ? [fromDbDate(row.date)] : []));
  return dates.sort()[0] ?? null;
}

const nextMonth = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number, 1));
  return date.toISOString().slice(0, 7);
};

// Akhiri bulan (spesifikasi KF-41, 5.10): mulai hari terakhir bulan itu (WIB), berurutan sejak
// bulan pertama yang punya data, konfirmasi dengan mengetik nama bulan, dan tidak bisa dibatalkan.
// Setelah diakhiri, data stok bulan itu tidak bisa diubah lagi.
export async function closeMonth(
  tx: Tx,
  user: UserContext,
  input: { month: string; confirmation: string },
) {
  assertSuperAdmin(user);
  const { month, from, to, label } = monthFromParam(input.month);
  // Kunci tunggal: satu penutupan bulan pada satu waktu (spesifikasi 3.20).
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(0, 0)`;
  // Pemeriksaan berurutan sesuai spesifikasi 3.16.
  if (await isMonthClosed(tx, from)) throw new BusinessError("MONTH_CLOSED");
  if (todayKey() < to) {
    throw new BusinessError(
      "MONTH_NOT_ENDED",
      `Bulan ${label} belum berakhir. Bulan ini bisa diakhiri mulai ${formatDateKey(to)}.`,
    );
  }
  if (input.confirmation.trim().toLowerCase() !== label.toLowerCase()) {
    throw new BusinessError("MONTH_CONFIRM_MISMATCH", `Ketik ${label} untuk mengakhiri bulan.`);
  }
  const first = await earliestDataDate(tx);
  if (first) {
    // Bulan terlama yang masih terbuka dan punya data harus diakhiri lebih dulu.
    for (let check = first.slice(0, 7); check < month; check = nextMonth(check)) {
      const range = monthFromParam(check);
      if (
        !(await isMonthClosed(tx, range.from)) &&
        (await monthHasData(tx, range.from, range.to))
      ) {
        throw new BusinessError("MONTH_ORDER", `Akhiri dulu bulan ${range.label}.`);
      }
    }
  }
  // Kiriman yang belum diterima atau selisihnya belum diputuskan masih akan mengubah stok bulan
  // ini, jadi harus selesai sebelum bulan dikunci.
  const range = { gte: toDbDate(from), lte: toDbDate(to) };
  const openShipments = await tx.shipment.count({
    where: {
      date: range,
      OR: [
        { status: { in: ["prepared", "in_transit"] } },
        {
          items: {
            some: {
              shortfallAction: null,
              receivedQuantity: { not: null },
              quantity: { gt: tx.shipmentItem.fields.receivedQuantity },
            },
          },
        },
      ],
    },
  });
  if (openShipments > 0) {
    throw new BusinessError(
      "MONTH_HAS_OPEN_SHIPMENTS",
      `Masih ada ${openShipments} kiriman di bulan ${label} yang belum diterima outlet atau selisihnya belum diputuskan. Selesaikan dulu di menu Pengiriman.`,
    );
  }

  await tx.period.upsert({
    where: { month: toDbDate(from) },
    update: { status: "closed", closedById: user.userId, closedAt: new Date() },
    create: {
      month: toDbDate(from),
      status: "closed",
      closedById: user.userId,
      closedAt: new Date(),
    },
  });
  // Spesifikasi 3.16 dan 4.3: id baris periode = bulan, alasan "Akhiri bulan".
  await writeAudit(tx, {
    tableName: "periods",
    recordId: month,
    action: "update",
    oldValues: { status: "open" },
    newValues: { status: "closed" },
    reason: "Akhiri bulan",
    userId: user.userId,
  });
}
