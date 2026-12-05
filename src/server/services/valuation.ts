import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Harga pokok rata-rata tertimbang per bulan (Tahap 2 #9, keputusan user 5 Desember 2026).
//
// Untuk setiap barang dan bulan, satu harga untuk semua lokasi:
//
//   rata-rata = (nilai stok awal bulan + nilai barang masuk berharga bulan itu)
//             / (jumlah stok awal bulan + jumlah barang masuk berharga bulan itu)
//
// - Stok awal bulan = jumlah semua mutasi di semua gudang sebelum tanggal 1, dinilai dengan
//   rata-rata bulan sebelumnya (bulan pertama: harga master pada tanggal 1).
// - Barang masuk berharga = pembelian (harga total baris; pembelian lama tanpa harga memakai harga
//   master pada tanggal belanja) dan stok awal gudang (harga master pada tanggalnya).
// - Kiriman antarlokasi, penyesuaian opname, dan koreksi tidak mengubah rata-rata: memindahkan
//   atau membetulkan jumlah barang tidak mengubah harga pokoknya.
// - Barang masuk yang tidak berharga sama sekali tidak ikut pembilang maupun penyebut.
// - Bila penyebutnya 0 (tidak ada stok dan tidak ada pembelian), rata-rata bulan sebelumnya
//   dipakai terus.
// Rata-rata dibulatkan ke 2 angka desimal; nilai = jumlah × rata-rata, dibulatkan ke rupiah per
// baris (aturan B6). Dihitung saat dibaca, jadi pembelian lama yang dibetulkan ikut terhitung.

type Decimal = Prisma.Decimal;
const zero = new Prisma.Decimal(0);

export type MonthKey = string; // "YYYY-MM"

const monthOf = (date: DateKey): MonthKey => date.slice(0, 7);

function nextMonth(month: MonthKey): MonthKey {
  const [year, value] = month.split("-").map(Number);
  return value === 12 ? `${year + 1}-01` : `${year}-${String(value + 1).padStart(2, "0")}`;
}

function previousMonth(month: MonthKey): MonthKey {
  const [year, value] = month.split("-").map(Number);
  return value === 1 ? `${year - 1}-12` : `${year}-${String(value - 1).padStart(2, "0")}`;
}

export class AverageCosts {
  constructor(private readonly byItem: Map<number, Map<MonthKey, Decimal | null>>) {}

  // Rata-rata bulan yang memuat tanggal itu.
  on(itemId: number, date: DateKey): Decimal | null {
    return this.ofMonth(itemId, monthOf(date));
  }

  ofMonth(itemId: number, month: MonthKey): Decimal | null {
    return this.byItem.get(itemId)?.get(month) ?? null;
  }

  // Rata-rata bulan sebelum tanggal itu: penilai stok awal bulan.
  beforeMonthOf(itemId: number, date: DateKey): Decimal | null {
    return this.ofMonth(itemId, previousMonth(monthOf(date)));
  }

  // Nilai rupiah sejumlah barang, dibulatkan ke rupiah; null bila barang belum berharga.
  value(itemId: number, date: DateKey, quantity: Decimal | string | number): Decimal | null {
    const average = this.on(itemId, date);
    return average ? valueOf(average, quantity) : null;
  }
}

export function valueOf(average: Decimal, quantity: Decimal | string | number) {
  return average.mul(quantity).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
}

type Inflow = { month: MonthKey; date: DateKey; quantity: Decimal; value: Decimal | null };

// Menghitung rata-rata semua bulan dari data pertama sampai bulan `untilDate`.
export async function getAverageCosts(
  tx: Tx,
  untilDate: DateKey,
  itemIds?: number[],
): Promise<AverageCosts> {
  const until = toDbDate(untilDate);
  const itemWhere = itemIds ? { itemId: { in: itemIds } } : {};
  // Berurutan: di dalam transaksi semua query memakai satu koneksi.
  const purchases = await tx.purchaseItem.findMany({
    where: { ...itemWhere, purchase: { date: { lte: until } } },
    select: { itemId: true, quantity: true, lineTotal: true, purchase: { select: { date: true } } },
  });
  const openings = await tx.stockMovement.findMany({
    where: { ...itemWhere, type: "opening_stock", date: { lte: until } },
    select: { itemId: true, quantity: true, date: true },
  });
  const masterPrices = await tx.itemPrice.findMany({
    where: { ...itemWhere, effectiveFrom: { lte: until } },
    orderBy: { effectiveFrom: "asc" },
    select: { itemId: true, pricePerUnit: true, effectiveFrom: true },
  });
  const netRows = await tx.$queryRaw<{ item_id: number; month: string; quantity: Decimal }[]>`
    SELECT item_id, to_char(date, 'YYYY-MM') AS month, sum(quantity) AS quantity
    FROM stock_movements
    WHERE date <= ${until}
      ${itemIds ? Prisma.sql`AND item_id IN (${Prisma.join(itemIds.length ? itemIds : [0])})` : Prisma.empty}
    GROUP BY item_id, month`;

  // Harga master per barang, terurut menurut tanggal berlaku.
  const masterOf = new Map<number, { from: DateKey; price: Decimal }[]>();
  for (const row of masterPrices) {
    const list = masterOf.get(row.itemId) ?? [];
    list.push({ from: fromDbDate(row.effectiveFrom), price: row.pricePerUnit });
    masterOf.set(row.itemId, list);
  }
  const masterOn = (itemId: number, date: DateKey) => {
    let found: Decimal | null = null;
    for (const entry of masterOf.get(itemId) ?? []) {
      if (entry.from > date) break;
      found = entry.price;
    }
    return found;
  };

  const inflowsOf = new Map<number, Inflow[]>();
  const addInflow = (itemId: number, inflow: Inflow) => {
    const list = inflowsOf.get(itemId) ?? [];
    list.push(inflow);
    inflowsOf.set(itemId, list);
  };
  for (const line of purchases) {
    const date = fromDbDate(line.purchase.date);
    const master = line.lineTotal ? null : masterOn(line.itemId, date);
    addInflow(line.itemId, {
      month: monthOf(date),
      date,
      quantity: line.quantity,
      value: line.lineTotal ?? (master ? valueOf(master, line.quantity) : null),
    });
  }
  for (const movement of openings) {
    const date = fromDbDate(movement.date);
    const master = masterOn(movement.itemId, date);
    addInflow(movement.itemId, {
      month: monthOf(date),
      date,
      quantity: movement.quantity,
      value: master ? master.mul(movement.quantity) : null,
    });
  }

  const netOf = new Map<number, Map<MonthKey, Decimal>>();
  for (const row of netRows) {
    const months = netOf.get(row.item_id) ?? new Map<MonthKey, Decimal>();
    months.set(row.month, new Prisma.Decimal(row.quantity));
    netOf.set(row.item_id, months);
  }

  const lastMonth = monthOf(untilDate);
  const byItem = new Map<number, Map<MonthKey, Decimal | null>>();
  const ids = new Set([...inflowsOf.keys(), ...netOf.keys()]);
  for (const itemId of ids) {
    const inflows = inflowsOf.get(itemId) ?? [];
    const net = netOf.get(itemId) ?? new Map<MonthKey, Decimal>();
    const firstMonth = [...inflows.map((entry) => entry.month), ...net.keys()].sort()[0];
    const averages = new Map<MonthKey, Decimal | null>();
    let previous: Decimal | null = null;
    let stockAtStart = zero;
    for (let month = firstMonth; month <= lastMonth; month = nextMonth(month)) {
      let numerator = zero;
      let denominator = zero;
      if (stockAtStart.greaterThan(0)) {
        const price = previous ?? masterOn(itemId, `${month}-01`);
        if (price) {
          numerator = numerator.add(price.mul(stockAtStart));
          denominator = denominator.add(stockAtStart);
        }
      }
      for (const inflow of inflows) {
        if (inflow.month !== month || inflow.value === null) continue;
        numerator = numerator.add(inflow.value);
        denominator = denominator.add(inflow.quantity);
      }
      const average: Decimal | null = denominator.greaterThan(0)
        ? numerator.div(denominator).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
        : previous;
      averages.set(month, average);
      previous = average;
      stockAtStart = stockAtStart.add(net.get(month) ?? zero);
    }
    byItem.set(itemId, averages);
  }
  return new AverageCosts(byItem);
}
