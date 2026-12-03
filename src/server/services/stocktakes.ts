import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import {
  assertStocktakeKeepsCentralPositive,
  dayLock,
  expectedQuantities,
  validateEntries,
  type CountEntryInput,
} from "@/server/services/counts";
import { isMonthClosed } from "@/server/services/periods";
import { recalculateFrom } from "@/server/services/recalc";
import { assertNotBeforeOpening, lockPairs } from "@/server/services/stock-guard";
import { fromDbDate, todayKey, toDbDate, type DateKey } from "@/server/time";

// Opname Gudang Pusat (keputusan 3 Desember 2026): Super Admin menghitung fisik stok Pusat secara
// berkala, boleh sebagian barang saja. Hasilnya sisa di akhir hari tanggal opname, jadi barang
// masuk dan keluar tanggal itu sudah dianggap terjadi. Selisih dengan catatan (lebih atau kurang)
// menjadi penyesuaian; tanpa persetujuan, tetapi catatan wajib bila ada selisih. Satu opname per
// tanggal; kesalahan dibetulkan lewat koreksi beralasan (correctDailyCount untuk Pusat).

export async function centralWarehouseId(tx: Tx) {
  const central = await tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true },
  });
  return central.id;
}

export async function submitStocktake(
  tx: Tx,
  user: UserContext,
  input: { date: DateKey; entries: CountEntryInput[]; note: string | null },
) {
  assertSuperAdmin(user);
  const centralId = await centralWarehouseId(tx);
  const pairs = input.entries.map((entry) => ({ warehouseId: centralId, itemId: entry.itemId }));
  await lockPairs(tx, [dayLock(centralId), ...pairs]);

  if (input.entries.length === 0) {
    throw new BusinessError("INVALID_INPUT", "Isi sisa fisik minimal satu barang.");
  }
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");
  // Opname mencocokkan catatan, jadi harus ada catatan dulu: stok awal Pusat pada atau sebelum tanggal ini.
  const opened = await tx.countSession.count({
    where: { warehouseId: centralId, type: "opening", date: { lte: toDbDate(input.date) } },
  });
  if (opened === 0) throw new BusinessError("STOCKTAKE_BEFORE_OPENING");
  await assertNotBeforeOpening(tx, [centralId], input.date);
  const existing = await tx.countSession.count({
    where: { warehouseId: centralId, type: "stocktake", date: toDbDate(input.date) },
  });
  if (existing > 0) throw new BusinessError("STOCKTAKE_EXISTS");
  await validateEntries(tx, centralId, input.entries);

  const expected = await expectedQuantities(
    tx,
    centralId,
    input.date,
    input.entries.map((entry) => entry.itemId),
  );
  const differences = input.entries.filter(
    (entry) =>
      !(expected.get(entry.itemId) ?? new Prisma.Decimal(0)).equals(entry.physicalQuantity),
  ).length;
  const note = input.note?.trim() || null;
  if (differences > 0 && (note?.length ?? 0) < 3) {
    throw new BusinessError("STOCKTAKE_NOTE_REQUIRED");
  }

  const session = await tx.countSession.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: centralId,
      type: "stocktake",
      status: "completed",
      note,
      completedById: user.userId,
      completedAt: new Date(),
    },
  });
  await tx.stockCount.createMany({
    data: input.entries.map((entry) => ({
      date: toDbDate(input.date),
      warehouseId: centralId,
      itemId: entry.itemId,
      type: "stocktake" as const,
      physicalQuantity: entry.physicalQuantity,
      createdById: user.userId,
    })),
  });
  await recalculateFrom(tx, pairs, input.date);
  await assertStocktakeKeepsCentralPositive(
    tx,
    centralId,
    input.entries.map((entry) => entry.itemId),
    input.date,
  );
  await writeAudit(tx, {
    tableName: "count_sessions",
    warehouseId: centralId,
    recordId: session.id,
    action: "create",
    newValues: {
      type: "stocktake",
      date: input.date,
      warehouseId: centralId,
      note,
      entries: input.entries.map((entry) => ({
        ...entry,
        expected: (expected.get(entry.itemId) ?? new Prisma.Decimal(0)).toString(),
      })),
    },
    userId: user.userId,
  });
  return { session, differences };
}

export type StocktakeListRow = {
  id: number;
  date: DateKey;
  itemCount: number;
  // Barang yang sisa fisiknya berbeda dari catatan (punya mutasi penyesuaian).
  differenceCount: number;
  note: string | null;
  completedBy: string;
  completedAt: Date;
};

// Riwayat opname Pusat, terbaru dulu, untuk melihat kapan terakhir opname dilakukan.
export async function listStocktakes(tx: Tx, user: UserContext, limit = 12) {
  assertSuperAdmin(user);
  const centralId = await centralWarehouseId(tx);
  const sessions = await tx.countSession.findMany({
    where: { warehouseId: centralId, type: "stocktake" },
    orderBy: { date: "desc" },
    take: limit,
    select: {
      id: true,
      date: true,
      note: true,
      completedAt: true,
      completedBy: { select: { name: true } },
    },
  });
  const rows: StocktakeListRow[] = [];
  for (const session of sessions) {
    const [itemCount, differenceCount] = [
      await tx.stockCount.count({
        where: { warehouseId: centralId, type: "stocktake", date: session.date },
      }),
      await tx.stockMovement.count({
        where: {
          warehouseId: centralId,
          stockCount: { type: "stocktake", date: session.date },
        },
      }),
    ];
    rows.push({
      id: session.id,
      date: fromDbDate(session.date),
      itemCount,
      differenceCount,
      note: session.note,
      completedBy: session.completedBy.name,
      completedAt: session.completedAt,
    });
  }
  return rows;
}
