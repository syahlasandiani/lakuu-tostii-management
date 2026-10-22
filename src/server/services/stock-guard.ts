import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { formatQuantity } from "@/lib/format";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import type { StockPair } from "@/server/services/recalc";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Mengunci pasangan gudang-barang sampai transaksi selesai, supaya dua perubahan bersamaan
// tidak sama-sama lolos pemeriksaan stok. Urutan kunci selalu sama untuk mencegah kebuntuan.
export async function lockPairs(tx: Tx, pairs: StockPair[]) {
  const sorted = [...pairs].sort((a, b) => a.warehouseId - b.warehouseId || a.itemId - b.itemId);
  for (const pair of sorted) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${pair.warehouseId}::int, ${pair.itemId}::int)`;
  }
}

// Saldo terendah sejak tanggal tertentu (termasuk semua mutasi yang sudah tercatat), beserta
// tanggal saat saldo itu terjadi. Dipakai untuk memastikan stok tidak pernah minus pada tanggal
// mana pun sesudah perubahan bertanggal mundur.
export async function lowestBalanceFrom(
  tx: Tx,
  warehouseId: number,
  itemId: number,
  fromDate: DateKey,
) {
  // Berurutan: di dalam transaksi semua query memakai satu koneksi.
  const opening = await tx.stockMovement.aggregate({
    where: { warehouseId, itemId, date: { lt: toDbDate(fromDate) } },
    _sum: { quantity: true },
  });
  const daily = await tx.stockMovement.groupBy({
    by: ["date"],
    where: { warehouseId, itemId, date: { gte: toDbDate(fromDate) } },
    _sum: { quantity: true },
    orderBy: { date: "asc" },
  });

  let balance = opening._sum.quantity ?? new Prisma.Decimal(0);
  let lowest = { balance, date: fromDate };
  for (const day of daily) {
    balance = balance.add(day._sum.quantity ?? 0);
    if (balance.lessThan(lowest.balance)) lowest = { balance, date: fromDbDate(day.date) };
  }
  return lowest;
}

// Pemeriksaan stok Pusat (spesifikasi 3.7, A5): dijalankan setelah mutasi ditulis di dalam
// transaksi. Bila saldo akhir hari Pusat minus pada tanggal mana pun sejak `fromDate`, seluruh
// transaksi dibatalkan. Pesan menyebut barang pertama; rinciannya memuat semua barang yang kurang.
// `requested`: jumlah yang diminta per barang dalam dokumen ini, supaya "tersedia" bisa dihitung.
export async function assertCentralNotNegative(
  tx: Tx,
  centralId: number,
  itemIds: number[],
  fromDate: DateKey,
  requested: Map<number, string> = new Map(),
) {
  const short: { itemId: number; name: string; unit: string; available: string }[] = [];
  for (const itemId of [...new Set(itemIds)]) {
    const lowest = await lowestBalanceFrom(tx, centralId, itemId, fromDate);
    if (!lowest.balance.isNegative()) continue;
    const item = await tx.item.findUniqueOrThrow({
      where: { id: itemId },
      select: { name: true, unit: true },
    });
    const available = Prisma.Decimal.max(
      lowest.balance.add(requested.get(itemId) ?? 0),
      0,
    ).toString();
    short.push({ itemId, name: item.name, unit: item.unit, available });
  }
  if (short.length > 0) {
    const [first] = short;
    throw new BusinessError(
      "CENTRAL_STOCK_SHORT",
      `Stok Pusat tidak cukup untuk ${first.name}. Tersedia ${formatQuantity(Number(first.available), first.unit)}.`,
      { short },
    );
  }
}
