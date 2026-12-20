import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";
import { EXPIRED_REMINDER_DAYS, EXPIRY_WARNING_DAYS } from "@/lib/expiry";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Kedaluwarsa versi ringan (Tahap 2 #10, keputusan user 5 Desember 2026). Tidak ada pelacakan
// batch. Sisa tiap pembelian diperkirakan dengan FIFO atas stok gabungan semua lokasi: barang yang
// dibeli lebih dulu dianggap dipakai lebih dulu, jadi stok yang tersisa berasal dari pembelian
// paling baru. Stok gabungan dibagi ke pembelian mulai dari yang terbaru; pembelian lama yang masih
// kebagian dan tanggal kedaluwarsanya dekat atau lewat menjadi peringatan. Peringatan hilang sendiri
// saat stok turun (pemakaian, kiriman, waste) sampai sisa pembelian itu dianggap habis.
// Barang dalam perjalanan (kiriman Disiapkan/Dikirim) belum ada di stok lokasi mana pun.

const DAY_MS = 24 * 60 * 60 * 1000;
const zero = new Prisma.Decimal(0);

export type ExpiryAlert = {
  itemId: number;
  name: string;
  unit: string;
  purchaseId: number;
  purchaseDate: DateKey;
  expiresOn: DateKey;
  // Hari menuju kedaluwarsa (negatif bila sudah lewat).
  daysLeft: number;
  // Perkiraan sisa barang dari pembelian ini (FIFO).
  quantity: string;
  // Stok barang ini sekarang per lokasi, supaya Super Admin tahu harus mencari ke mana.
  locations: { name: string; quantity: string }[];
};

export async function getExpiryAlerts(tx: Tx, today: DateKey): Promise<ExpiryAlert[]> {
  const todayDate = toDbDate(today);
  const warnUntil = new Date(todayDate.getTime() + EXPIRY_WARNING_DAYS * DAY_MS);
  const expiredSince = new Date(todayDate.getTime() - EXPIRED_REMINDER_DAYS * DAY_MS);

  // Barang yang punya pembelian dengan tanggal kedaluwarsa dalam jendela peringatan.
  const candidates = await tx.purchaseItem.findMany({
    where: {
      expiresOn: { gte: expiredSince, lte: warnUntil },
      purchase: { date: { lte: todayDate } },
    },
    distinct: ["itemId"],
    select: { itemId: true },
  });
  const alerts: ExpiryAlert[] = [];
  // Berurutan: di dalam transaksi semua query memakai satu koneksi.
  for (const { itemId } of candidates) {
    const stock = await tx.stockMovement.groupBy({
      by: ["warehouseId"],
      where: { itemId, date: { lte: todayDate } },
      _sum: { quantity: true },
    });
    const total = stock.reduce((sum, row) => sum.add(row._sum.quantity ?? zero), zero);
    if (!total.greaterThan(0)) continue;

    // Semua pembelian barang ini, terbaru dulu (pembelian tanpa tanggal kedaluwarsa ikut menghabiskan
    // jatah stok, karena barangnya juga ada di gudang).
    const lines = await tx.purchaseItem.findMany({
      where: { itemId, purchase: { date: { lte: todayDate } } },
      orderBy: [{ purchase: { date: "desc" } }, { id: "desc" }],
      select: {
        purchaseId: true,
        quantity: true,
        expiresOn: true,
        purchase: { select: { date: true } },
        item: { select: { name: true, unit: true } },
      },
    });
    const warehouses = await tx.warehouse.findMany({
      where: { id: { in: stock.map((row) => row.warehouseId) } },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    });
    const locations = warehouses.flatMap((warehouse) => {
      const quantity = stock.find((row) => row.warehouseId === warehouse.id)?._sum.quantity;
      return quantity && quantity.greaterThan(0)
        ? [{ name: warehouse.name, quantity: quantity.toString() }]
        : [];
    });

    let remaining = total;
    for (const line of lines) {
      if (!remaining.greaterThan(0)) break;
      const share = Prisma.Decimal.min(line.quantity, remaining);
      remaining = remaining.sub(share);
      if (!line.expiresOn || line.expiresOn > warnUntil || line.expiresOn < expiredSince) continue;
      alerts.push({
        itemId,
        name: line.item.name,
        unit: line.item.unit,
        purchaseId: line.purchaseId,
        purchaseDate: fromDbDate(line.purchase.date),
        expiresOn: fromDbDate(line.expiresOn),
        daysLeft: Math.round((line.expiresOn.getTime() - todayDate.getTime()) / DAY_MS),
        quantity: share.toString(),
        locations,
      });
    }
  }
  // Yang paling dekat (atau sudah lewat) di atas.
  return alerts.sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name, "id"));
}
