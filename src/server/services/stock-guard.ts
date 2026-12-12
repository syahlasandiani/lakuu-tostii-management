import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { formatDateKey, formatQuantity } from "@/lib/format";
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

// Stok dihitung mulai stok awal gudang: hitung fisik itu menjadi saldo pada tanggalnya, jadi
// mutasi yang bertanggal sebelumnya akan tertelan tanpa terlihat. Mutasi seperti itu ditolak.
export async function assertNotBeforeOpening(tx: Tx, warehouseIds: number[], date: DateKey) {
  const opening = await tx.countSession.findFirst({
    where: { type: "opening", warehouseId: { in: warehouseIds }, date: { gt: toDbDate(date) } },
    orderBy: { date: "desc" },
    select: { date: true, warehouse: { select: { name: true } } },
  });
  if (!opening) return;
  const openedOn = formatDateKey(fromDbDate(opening.date));
  throw new BusinessError(
    "BEFORE_OPENING",
    `Stok awal ${opening.warehouse.name} tercatat ${openedOn}, jadi tanggal ${formatDateKey(date)} tidak bisa dipakai. Pilih ${openedOn} atau sesudahnya.`,
    { openingDate: fromDbDate(opening.date) },
  );
}

// Saldo akhir hari terendah sejak tanggal tertentu (termasuk semua mutasi yang sudah tercatat),
// beserta tanggal saat saldo itu terjadi. Saldo akhir tanggal pertama sudah memuat mutasinya,
// jadi barang yang dibeli hari ini bisa langsung dikirim hari ini. Dipakai untuk memastikan stok tidak pernah minus pada tanggal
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
  // Tanpa mutasi pada tanggal pertama, saldo akhirnya sama dengan saldo sebelumnya.
  let lowest: { balance: Prisma.Decimal; date: DateKey } | null =
    daily[0] && fromDbDate(daily[0].date) === fromDate ? null : { balance, date: fromDate };
  for (const day of daily) {
    balance = balance.add(day._sum.quantity ?? 0);
    if (!lowest || balance.lessThan(lowest.balance)) {
      lowest = { balance, date: fromDbDate(day.date) };
    }
  }
  return lowest ?? { balance, date: fromDate };
}

// Pemeriksaan stok Pusat (spesifikasi 3.7, A5): dijalankan setelah mutasi ditulis di dalam
// transaksi. Bila saldo akhir hari Pusat minus pada tanggal mana pun sejak `fromDate`, seluruh
// transaksi dibatalkan. Pesan menyebut semua barang yang kurang beserta stok yang tersedia, supaya
// semuanya bisa diperbaiki sekaligus.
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
  if (short.length === 1) {
    const [first] = short;
    throw new BusinessError(
      "CENTRAL_STOCK_SHORT",
      `Stok Pusat tidak cukup untuk ${first.name}. Tersedia ${formatQuantity(Number(first.available), first.unit)}.`,
      { short },
    );
  }
  if (short.length > 1) {
    const names = short.map(
      (line) => `${line.name} (tersedia ${formatQuantity(Number(line.available), line.unit)})`,
    );
    const listed = `${names.slice(0, -1).join(", ")}${names.length > 2 ? "," : ""} dan ${names.at(-1)}`;
    throw new BusinessError("CENTRAL_STOCK_SHORT", `Stok Pusat tidak cukup untuk ${listed}.`, {
      short,
    });
  }
}

// Opname Pusat dicatat sebagai sisa di akhir hari (keputusan 3 Desember 2026). Setelah opname
// tanggal itu tersimpan, barang masuk atau keluar Pusat bertanggal sama tidak bisa lagi dicatat,
// diubah, atau dibatalkan: tidak ada cara mengetahui apakah barang itu sudah ikut terhitung.
// Tanggal sebelum opname tetap boleh, karena hasil opname sudah memuat barang itu.
// Dipanggil setelah lockPairs, supaya opname yang sedang disimpan untuk barang yang sama sudah terlihat.
export async function assertNoStocktakeOn(tx: Tx, pairs: StockPair[], dates: DateKey[]) {
  const central = await tx.warehouse.findFirst({
    where: { type: "central" },
    select: { id: true },
  });
  if (!central || !pairs.some((pair) => pair.warehouseId === central.id)) return;
  const found = await tx.countSession.findFirst({
    where: {
      warehouseId: central.id,
      type: "stocktake",
      date: { in: [...new Set(dates)].map(toDbDate) },
    },
    select: { date: true },
  });
  if (found) {
    throw new BusinessError(
      "STOCKTAKE_DAY_LOCKED",
      `Opname Pusat ${formatDateKey(fromDbDate(found.date))} sudah dicatat, jadi barang masuk atau keluar Pusat bertanggal itu tidak bisa dicatat atau diubah lagi. Pakai tanggal sesudahnya, atau koreksi opname-nya.`,
    );
  }
}
