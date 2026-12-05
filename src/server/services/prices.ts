import "server-only";

import { formatDateKey } from "@/lib/format";
import { PRICE_AVERAGE_DAYS } from "@/lib/price-alert";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Asal harga: dari pembelian (harga total baris / jumlah) atau dari harga master yang diisi manual.
export type PriceSource = "purchase" | "master";

export type PriceOn = {
  pricePerUnit: Prisma.Decimal;
  effectiveFrom: Date;
  source: PriceSource;
};

// Harga per satuan dari satu baris pembelian, dibulatkan ke 2 angka desimal (setengah ke atas).
export function unitPriceOf(lineTotal: Prisma.Decimal, quantity: Prisma.Decimal) {
  return lineTotal.div(quantity).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

// Harga pembelian terakhir yang tidak melewati tanggal itu (pembelian dengan harga saja).
async function lastPurchasePrice(tx: Tx, itemId: number, dateKey: DateKey) {
  return tx.purchaseItem.findFirst({
    where: {
      itemId,
      lineTotal: { not: null },
      purchase: { date: { lte: toDbDate(dateKey) } },
    },
    orderBy: [{ purchase: { date: "desc" } }, { id: "desc" }],
    select: { lineTotal: true, quantity: true, purchase: { select: { date: true } } },
  });
}

// Harga yang berlaku pada tanggal tertentu (Tahap 2, 5 Desember 2026): yang paling baru di antara
// harga pembelian terakhir dan harga master terakhir, keduanya tidak melewati tanggal itu. Bila
// tanggalnya sama, harga pembelian yang dipakai. Harga master tetap menjadi cadangan untuk barang
// yang belum pernah dibeli lewat sistem dan untuk menilai stok awal.
export async function getPriceOn(
  tx: Tx,
  itemId: number,
  dateKey: DateKey,
): Promise<PriceOn | null> {
  const [master, purchase] = await Promise.all([
    tx.itemPrice.findFirst({
      where: { itemId, effectiveFrom: { lte: toDbDate(dateKey) } },
      orderBy: { effectiveFrom: "desc" },
      select: { pricePerUnit: true, effectiveFrom: true },
    }),
    lastPurchasePrice(tx, itemId, dateKey),
  ]);
  const fromPurchase: PriceOn | null =
    purchase?.lineTotal != null
      ? {
          pricePerUnit: unitPriceOf(purchase.lineTotal, purchase.quantity),
          effectiveFrom: purchase.purchase.date,
          source: "purchase",
        }
      : null;
  const fromMaster: PriceOn | null = master ? { ...master, source: "master" } : null;
  if (fromPurchase && fromMaster) {
    return fromMaster.effectiveFrom > fromPurchase.effectiveFrom ? fromMaster : fromPurchase;
  }
  return fromPurchase ?? fromMaster;
}

// Harga pembelian terakhir semua barang sampai tanggal itu, sekali kueri (untuk daftar barang).
// excludePurchaseId: pembelian yang sedang diubah tidak dihitung sebagai "harga terakhir".
export async function lastPurchasePrices(tx: Tx, dateKey: DateKey, excludePurchaseId = 0) {
  const rows = await tx.$queryRaw<
    {
      item_id: number;
      line_total: Prisma.Decimal;
      quantity: Prisma.Decimal;
      store: string | null;
      date: Date;
    }[]
  >`
    SELECT DISTINCT ON (pi.item_id) pi.item_id, pi.line_total, pi.quantity, pi.store, p.date
    FROM purchase_items pi
    JOIN purchases p ON p.id = pi.purchase_id
    WHERE pi.line_total IS NOT NULL
      AND p.date <= ${toDbDate(dateKey)}
      AND p.id <> ${excludePurchaseId}
    ORDER BY pi.item_id, p.date DESC, pi.id DESC`;
  return new Map(
    rows.map((row) => [
      row.item_id,
      {
        pricePerUnit: unitPriceOf(
          new Prisma.Decimal(row.line_total),
          new Prisma.Decimal(row.quantity),
        ),
        effectiveFrom: fromDbDate(row.date),
        store: row.store,
      },
    ]),
  );
}

// Rata-rata tertimbang harga per satuan dari pembelian (total rupiah / total jumlah) dalam jendela
// PRICE_AVERAGE_DAYS hari sampai tanggal itu, per barang, untuk peringatan kenaikan harga.
// excludePurchaseId: pembelian yang sedang diperiksa tidak ikut menjadi pembandingnya sendiri.
export async function averagePurchasePrices(
  tx: Tx,
  dateKey: DateKey,
  excludePurchaseId = 0,
  itemIds?: number[],
) {
  const end = toDbDate(dateKey);
  const start = new Date(end.getTime() - (PRICE_AVERAGE_DAYS - 1) * 24 * 60 * 60 * 1000);
  const itemFilter =
    itemIds && itemIds.length > 0
      ? Prisma.sql`AND pi.item_id IN (${Prisma.join(itemIds)})`
      : Prisma.empty;
  const rows = await tx.$queryRaw<
    { item_id: number; total: Prisma.Decimal; quantity: Prisma.Decimal; lines: bigint }[]
  >`
    SELECT pi.item_id, sum(pi.line_total) AS total, sum(pi.quantity) AS quantity,
           count(*) AS lines
    FROM purchase_items pi
    JOIN purchases p ON p.id = pi.purchase_id
    WHERE pi.line_total IS NOT NULL
      AND p.date BETWEEN ${start} AND ${end}
      AND p.id <> ${excludePurchaseId}
      ${itemFilter}
    GROUP BY pi.item_id`;
  return new Map(
    rows.map((row) => [
      row.item_id,
      {
        average: unitPriceOf(new Prisma.Decimal(row.total), new Prisma.Decimal(row.quantity)),
        lines: Number(row.lines),
      },
    ]),
  );
}

// Mengubah harga berarti menambah baris baru; harga lama tidak diubah (briefing: Satuan dan harga).
export async function addPrice(
  tx: Tx,
  user: UserContext,
  input: { itemId: number; pricePerUnit: string; effectiveFrom: DateKey },
) {
  assertSuperAdmin(user);
  if (await isMonthClosed(tx, input.effectiveFrom)) throw new BusinessError("PRICE_MONTH_CLOSED");

  const existing = await tx.itemPrice.findUnique({
    where: {
      itemId_effectiveFrom: { itemId: input.itemId, effectiveFrom: toDbDate(input.effectiveFrom) },
    },
    select: { id: true },
  });
  if (existing) {
    throw new BusinessError(
      "PRICE_DATE_TAKEN",
      `Sudah ada harga yang berlaku mulai ${formatDateKey(input.effectiveFrom)}. Pilih tanggal lain.`,
    );
  }

  const price = await tx.itemPrice.create({
    data: {
      itemId: input.itemId,
      pricePerUnit: input.pricePerUnit,
      effectiveFrom: toDbDate(input.effectiveFrom),
    },
  });
  await writeAudit(tx, {
    tableName: "item_prices",
    recordId: price.id,
    action: "create",
    newValues: {
      itemId: input.itemId,
      pricePerUnit: price.pricePerUnit,
      effectiveFrom: input.effectiveFrom,
    },
    userId: user.userId,
  });
  return price;
}
