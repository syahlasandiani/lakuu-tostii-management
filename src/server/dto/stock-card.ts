import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { MovementType } from "@/generated/prisma/enums";
import { shipmentNumber } from "@/lib/shipment-number";
import { wasteReasonLabel } from "@/lib/waste";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { getAverageCosts } from "@/server/services/valuation";
import { fromDbDate, previousDateKey, toDbDate, type DateKey } from "@/server/time";

// Kartu stok (menu Pemakaian): setiap mutasi satu barang di satu gudang secara berurutan, dengan
// stok sesudah tiap mutasi. Sumbernya buku mutasi (stock_movements), sumber yang sama dengan angka
// stok di halaman lain, jadi stok akhir selalu sama dengan halaman Stok Barang pada tanggal itu.
// Hanya untuk Super Admin (berisi tautan ke pembelian dan kiriman).

export type StockCardSummaryRow = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  opening: string;
  in: string;
  out: string;
  closing: string;
  movements: number;
  // Pemakaian (dari rekap stok) dan waste dalam rentang, sebagai jumlah keluar (positif).
  usage: string;
  waste: string;
  // Nilai rupiah menurut harga rata-rata tertimbang (Tahap 2 #9): stok awal memakai rata-rata
  // sehari sebelum rentang, sisanya rata-rata pada akhir rentang. null bila barang belum berharga.
  openingValue: string | null;
  inValue: string | null;
  outValue: string | null;
  usageValue: string | null;
  wasteValue: string | null;
  closingValue: string | null;
};

export type StockCardEntry = {
  id: number;
  date: string;
  type: MovementType;
  label: string;
  // Keterangan asal mutasi, misalnya nomor surat jalan; href bila dokumennya bisa dibuka.
  reference: string | null;
  href: string | null;
  in: string | null;
  out: string | null;
  balance: string;
};

// Urutan mutasi dalam satu tanggal: stok awal paling dulu, lalu barang masuk dan keluar menurut
// urutan dicatat (misalnya kiriman keluar sebelum selisihnya kembali ke Pusat), lalu hasil rekap
// stok. Rekap dihitung pada akhir hari, dan mutasinya dibuat ulang setiap kali ada transaksi
// bertanggal mundur, jadi urutan catatnya tidak bisa dipakai.
const typeOrder: Record<MovementType, number> = {
  opening_stock: 0,
  purchase: 1,
  shipment_in: 1,
  shipment_out: 1,
  waste: 1,
  usage: 2,
  adjustment: 2,
};

const zero = new Prisma.Decimal(0);

// Ringkasan semua barang di satu gudang untuk rentang tanggal (inklusif): stok awal, total
// masuk, total keluar, dan stok akhir. Barang aktif yang terdaftar selalu tampil; barang lain
// hanya bila punya mutasi di gudang ini.
export async function getStockCardSummary(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  from: DateKey,
  to: DateKey,
): Promise<StockCardSummaryRow[]> {
  assertSuperAdmin(user);
  const range = { gte: toDbDate(from), lte: toDbDate(to) };

  // Berurutan: di dalam transaksi semua query memakai satu koneksi.
  const before = await tx.stockMovement.groupBy({
    by: ["itemId"],
    where: { warehouseId, date: { lt: toDbDate(from) } },
    _sum: { quantity: true },
  });
  const incoming = await tx.stockMovement.groupBy({
    by: ["itemId"],
    where: { warehouseId, date: range, quantity: { gt: 0 } },
    _sum: { quantity: true },
    _count: { _all: true },
  });
  const outgoing = await tx.stockMovement.groupBy({
    by: ["itemId"],
    where: { warehouseId, date: range, quantity: { lt: 0 } },
    _sum: { quantity: true },
    _count: { _all: true },
  });

  const consumed = await tx.stockMovement.groupBy({
    by: ["itemId", "type"],
    where: { warehouseId, date: range, type: { in: ["usage", "waste"] } },
    _sum: { quantity: true },
  });

  const movedIds = [...new Set([...before, ...incoming, ...outgoing].map((row) => row.itemId))];
  const items = await tx.item.findMany({
    where: {
      OR: [
        { status: "active", warehouseItems: { some: { warehouseId } } },
        { id: { in: movedIds } },
      ],
    },
    select: { id: true, code: true, name: true, unit: true, category: { select: { name: true } } },
    orderBy: { code: "asc" },
  });

  const openingOf = new Map(before.map((row) => [row.itemId, row._sum.quantity ?? zero]));
  const inOf = new Map(incoming.map((row) => [row.itemId, row]));
  const outOf = new Map(outgoing.map((row) => [row.itemId, row]));
  const consumedOf = (itemId: number, type: "usage" | "waste") =>
    (
      consumed.find((row) => row.itemId === itemId && row.type === type)?._sum.quantity ?? zero
    ).neg();
  const costs = await getAverageCosts(tx, to);
  const openingDate = previousDateKey(from);
  const valueText = (itemId: number, date: DateKey, quantity: Prisma.Decimal) =>
    costs.value(itemId, date, quantity)?.toFixed(0) ?? null;

  return items.map((item) => {
    const opening = openingOf.get(item.id) ?? zero;
    const totalIn = inOf.get(item.id)?._sum.quantity ?? zero;
    // Disimpan negatif di buku mutasi; ditampilkan sebagai jumlah keluar (positif).
    const totalOut = (outOf.get(item.id)?._sum.quantity ?? zero).neg();
    const closing = opening.add(totalIn).sub(totalOut);
    const usage = consumedOf(item.id, "usage");
    const waste = consumedOf(item.id, "waste");
    return {
      itemId: item.id,
      code: item.code,
      name: item.name,
      category: item.category.name,
      unit: item.unit,
      opening: opening.toString(),
      in: totalIn.toString(),
      out: totalOut.toString(),
      closing: closing.toString(),
      movements: (inOf.get(item.id)?._count._all ?? 0) + (outOf.get(item.id)?._count._all ?? 0),
      usage: usage.toString(),
      waste: waste.toString(),
      openingValue: valueText(item.id, openingDate, opening),
      inValue: valueText(item.id, to, totalIn),
      outValue: valueText(item.id, to, totalOut),
      usageValue: valueText(item.id, to, usage),
      wasteValue: valueText(item.id, to, waste),
      closingValue: valueText(item.id, to, closing),
    };
  });
}

// Rincian satu barang: stok awal sebelum rentang, lalu setiap mutasi dengan stok sesudahnya.
export async function getStockCard(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  itemId: number,
  from: DateKey,
  to: DateKey,
) {
  assertSuperAdmin(user);
  const warehouse = await tx.warehouse.findUnique({
    where: { id: warehouseId },
    select: { id: true, name: true, type: true },
  });
  const item = await tx.item.findUnique({
    where: { id: itemId },
    select: { id: true, code: true, name: true, unit: true, category: { select: { name: true } } },
  });
  if (!warehouse || !item) return null;

  const opening = await tx.stockMovement.aggregate({
    where: { warehouseId, itemId, date: { lt: toDbDate(from) } },
    _sum: { quantity: true },
  });
  const movements = await tx.stockMovement.findMany({
    where: { warehouseId, itemId, date: { gte: toDbDate(from), lte: toDbDate(to) } },
    select: {
      id: true,
      date: true,
      type: true,
      quantity: true,
      purchaseItem: { select: { purchase: { select: { id: true, note: true } } } },
      stockCount: { select: { type: true } },
      wasteRecord: { select: { reason: true, note: true } },
      shipmentItem: {
        select: {
          shipment: {
            select: {
              id: true,
              createdAt: true,
              purchaseId: true,
              toWarehouse: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  movements.sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() || typeOrder[a.type] - typeOrder[b.type] || a.id - b.id,
  );

  const central = warehouse.type === "central";
  let balance = opening._sum.quantity ?? zero;
  let totalIn = zero;
  let totalOut = zero;
  const entries: StockCardEntry[] = movements.map((row) => {
    balance = balance.add(row.quantity);
    if (row.quantity.greaterThan(0)) totalIn = totalIn.add(row.quantity);
    else totalOut = totalOut.sub(row.quantity);
    const date = fromDbDate(row.date);
    const shipment = row.shipmentItem?.shipment;
    const purchase = row.purchaseItem?.purchase;
    const number = shipment ? shipmentNumber(shipment.id, shipment.createdAt) : null;

    let label: string;
    let reference: string | null = null;
    let href: string | null = null;
    switch (row.type) {
      case "opening_stock":
        // "Stok awal" di kartu dipakai untuk stok di awal periode; ini hitungan pertama gudang.
        label = "Hitung stok awal";
        break;
      case "purchase":
        label = "Pembelian";
        reference = purchase?.note ?? null;
        href = purchase ? `/super/stock/purchases/${purchase.id}` : null;
        break;
      case "shipment_out":
        label = `Kirim ke ${shipment?.toWarehouse.name ?? "outlet"}`;
        reference = number;
        href = shipment ? `/super/stock/shipments/${shipment.id}` : null;
        break;
      case "shipment_in":
        // Di Gudang Pusat, mutasi masuk dari kiriman berarti selisih kiriman yang dibawa kembali.
        label = central
          ? `Masuk dari selisih kiriman ke ${shipment?.toWarehouse.name ?? "outlet"}`
          : shipment?.purchaseId
            ? "Terima kiriman (dari pembelian)"
            : "Terima kiriman dari Pusat";
        reference = number;
        href = shipment ? `/super/stock/shipments/${shipment.id}` : null;
        break;
      case "waste":
        label = `Barang terbuang: ${wasteReasonLabel[row.wasteRecord?.reason ?? "damaged"].toLowerCase()}`;
        reference = row.wasteRecord?.note ?? null;
        href = `/super/stock/waste?warehouse=${warehouseId}&month=${date.slice(0, 7)}`;
        break;
      case "usage":
        label = "Pemakaian (rekap stok)";
        href = `/super/stock/counts/${warehouseId}?date=${date}`;
        break;
      case "adjustment":
        if (row.stockCount?.type === "stocktake") {
          label = row.quantity.greaterThan(0)
            ? "Penyesuaian opname, sisa lebih banyak"
            : "Penyesuaian opname, sisa kurang";
          href = `/super/stock/stocktake?date=${date}`;
        } else if (row.stockCount?.type === "opening") {
          label = "Penyesuaian stok awal";
          href = null;
        } else {
          label = row.quantity.greaterThan(0)
            ? "Penyesuaian, sisa lebih banyak (rekap stok)"
            : "Penyesuaian (rekap stok)";
          href = `/super/stock/counts/${warehouseId}?date=${date}`;
        }
        break;
    }
    return {
      id: row.id,
      date,
      type: row.type,
      label,
      reference,
      href,
      in: row.quantity.greaterThan(0) ? row.quantity.toString() : null,
      out: row.quantity.lessThan(0) ? row.quantity.neg().toString() : null,
      balance: balance.toString(),
    };
  });

  const openingBalance = opening._sum.quantity ?? zero;
  return {
    warehouse,
    item: {
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      category: item.category.name,
    },
    from,
    to,
    opening: openingBalance.toString(),
    in: totalIn.toString(),
    out: totalOut.toString(),
    closing: balance.toString(),
    entries,
  };
}

export type StockCard = NonNullable<Awaited<ReturnType<typeof getStockCard>>>;
