import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";
import { fromDbDate, nextDateKey, toDbDate, type DateKey } from "@/server/time";

export type StockPair = { warehouseId: number; itemId: number };

// Semua hitung fisik (rekap harian dan stok awal) menjadi "jangkar": setelah tanggal itu stok sistem
// sama persis dengan sisa fisik (spesifikasi 3.9).
const ANCHOR_TYPES = ["daily", "opening"] as const;

// Dipanggil setiap kali data sumber stok (pembelian, pengiriman, hitung fisik)
// bertanggal D berubah. Semua hitung fisik pada atau setelah D dihitung ulang berurutan:
//   seharusnya ada = saldo sebelumnya + mutasi lain pada tanggal itu
//   selisih        = sisa fisik − seharusnya ada; 0 → tanpa mutasi
//   harian (3.8)   : selisih < 0 → pemakaian; selisih > 0 → penyesuaian bertanda kuning
//   stok awal (3.5): selisih > 0 → stok awal; selisih < 0 → penyesuaian bertanda kuning
// Baris yang tidak berubah tidak disentuh, jadi hitung ulang dua kali tidak mengubah apa pun.
// Pasangan gudang-barang harus sudah dikunci pemanggil (lockPairs).
export async function recalculateFrom(tx: Tx, pairs: StockPair[], fromDate: DateKey) {
  for (const pair of pairs) await recalculatePair(tx, pair, fromDate);
}

async function recalculatePair(tx: Tx, { warehouseId, itemId }: StockPair, fromDate: DateKey) {
  const from = toDbDate(fromDate);
  const counts = await tx.stockCount.findMany({
    where: { warehouseId, itemId, type: { in: [...ANCHOR_TYPES] }, date: { gte: from } },
    orderBy: { date: "asc" },
    include: { stockMovements: true },
  });
  if (counts.length === 0) return;
  // Pada tanggal yang sama, stok awal dihitung sebelum rekap harian.
  counts.sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() ||
      Number(b.type === "opening") - Number(a.type === "opening"),
  );

  // Berurutan, bukan paralel: query di dalam satu transaksi memakai satu koneksi.
  const opening = await tx.stockMovement.aggregate({
    where: { warehouseId, itemId, date: { lt: from } },
    _sum: { quantity: true },
  });
  // Mutasi selain hasil hitung fisik jangkar, dijumlah per tanggal.
  const others = await tx.stockMovement.groupBy({
    by: ["date"],
    where: {
      warehouseId,
      itemId,
      date: { gte: from, lte: counts[counts.length - 1].date },
      OR: [{ stockCountId: null }, { stockCount: { type: { notIn: [...ANCHOR_TYPES] } } }],
    },
    _sum: { quantity: true },
  });
  const otherByDate = new Map(
    others.map((row) => [fromDbDate(row.date), row._sum.quantity ?? new Prisma.Decimal(0)]),
  );

  let balance = opening._sum.quantity ?? new Prisma.Decimal(0);
  let lastDate = fromDate;
  for (const count of counts) {
    const date = fromDbDate(count.date);
    const isOpening = count.type === "opening";

    // Untuk stok awal, mutasi lain pada tanggal yang sama terjadi SETELAH stok awal.
    // Untuk rekap harian (tutup toko), mutasi lain pada tanggal itu terjadi SEBELUM rekap.
    for (const [otherDate, quantity] of otherByDate) {
      const applies = isOpening
        ? otherDate >= lastDate && otherDate < date
        : otherDate >= lastDate && otherDate <= date;
      if (applies) {
        balance = balance.add(quantity);
        otherByDate.delete(otherDate);
      }
    }
    await syncCountMovement(tx, count, count.physicalQuantity.sub(balance));
    balance = count.physicalQuantity;
    lastDate = isOpening ? date : nextDateKey(date);
  }
}

type CountWithMovements = Prisma.StockCountGetPayload<{ include: { stockMovements: true } }>;

async function syncCountMovement(tx: Tx, count: CountWithMovements, difference: Prisma.Decimal) {
  const existing = count.stockMovements[0] ?? null;
  if (difference.isZero()) {
    if (existing) await tx.stockMovement.delete({ where: { id: existing.id } });
    return;
  }

  const type =
    count.type === "daily" && difference.isNegative()
      ? "usage"
      : count.type === "opening" && difference.isPositive()
        ? "opening_stock"
        : "adjustment";
  if (existing && existing.type === type && existing.quantity.equals(difference)) return;

  const data = {
    quantity: difference,
    type,
    // Penyesuaian selalu ditinjau ulang bila angkanya berubah.
    needsReview: type === "adjustment",
    reviewedById: null,
    reviewedAt: null,
    reviewNote: null,
  } as const;
  if (existing) {
    await tx.stockMovement.update({ where: { id: existing.id }, data });
  } else {
    await tx.stockMovement.create({
      data: {
        ...data,
        date: count.date,
        warehouseId: count.warehouseId,
        itemId: count.itemId,
        stockCountId: count.id,
      },
    });
  }
}
