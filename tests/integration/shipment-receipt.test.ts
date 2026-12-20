import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getAttentionItems } from "@/server/services/attention";
import {
  cancelShipment,
  createShipment,
  dispatchShipment,
  resolveShortfall,
  updateShipment,
} from "@/server/services/shipments";
import { submitDailyCount } from "@/server/services/counts";
import { getPurchaseDetail } from "@/server/services/purchase-queries";
import { createPurchase, updatePurchase } from "@/server/services/purchases";
import { getStockLevels } from "@/server/services/stock";
import { fromDbDate, nextDateKey, previousDateKey, todayKey, zonedDateTime } from "@/server/time";
import {
  addPurchaseMovement,
  contextFor,
  createTestOutlet,
  inRollback,
  TOSTII_ADMIN_EMAIL,
  receiveSent,
  SIGNED_DISPATCH,
} from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);

// Outlet uji dengan stok Gudang Pusat 40 kg gula dan 100 cup, lalu satu kiriman yang masih diantar.
async function setup(tx: Tx) {
  const base = await createTestOutlet(tx);
  const { boss, pusat, outlet, gula, cup } = base;
  for (const [itemId, quantity] of [
    [gula.id, "40"],
    [cup.id, "100"],
  ] as const) {
    await addPurchaseMovement(tx, {
      userId: boss.userId,
      itemId,
      warehouseId: pusat.id,
      quantity,
      date: yesterday,
    });
  }
  const shipment = await createShipment(tx, boss, {
    date: yesterday,
    toWarehouseId: outlet.id,
    note: null,
    items: [
      { itemId: gula.id, quantity: "10" },
      { itemId: cup.id, quantity: "50" },
    ],
  });
  const level = async (warehouseId: number, itemId: number) =>
    (await getStockLevels(tx, warehouseId, today)).get(itemId);
  return { ...base, shipment, level };
}

describe("penerimaan kiriman oleh admin outlet", () => {
  // Keputusan 28 Nov: barang keluar Pusat saat dikirim; stok outlet baru bertambah setelah outlet
  // mengonfirmasi penerimaan (masukan bimbingan dosen).
  it("Pusat berkurang saat kiriman dicatat; outlet bertambah setelah Diterima", async () => {
    await inRollback(async (tx) => {
      const { admin, pusat, outlet, gula, cup, shipment, level } = await setup(tx);
      expect(shipment.status).toBe("prepared");
      expect(await level(pusat.id, gula.id)).toBe("30");
      expect(await level(pusat.id, cup.id)).toBe("50");
      expect(await level(outlet.id, gula.id)).toBeUndefined();
      // Keluar Pusat bertanggal kirim, sebesar jumlah dikirim.
      const outgoing = await tx.stockMovement.findMany({
        where: {
          warehouseId: pusat.id,
          type: "shipment_out",
          shipmentItem: { shipmentId: shipment.id },
        },
      });
      expect(outgoing.map((row) => fromDbDate(row.date))).toEqual([yesterday, yesterday]);

      await receiveSent(tx, admin, shipment.id, {
        items: [
          { itemId: gula.id, receivedQuantity: "10" },
          { itemId: cup.id, receivedQuantity: "50" },
        ],
        note: null,
      });
      expect(await level(outlet.id, gula.id)).toBe("10");
      expect(await level(outlet.id, cup.id)).toBe("50");
      // Penerimaan tidak mengubah stok Pusat lagi.
      expect(await level(pusat.id, gula.id)).toBe("30");
      expect(await level(pusat.id, cup.id)).toBe("50");

      const saved = await tx.shipment.findUniqueOrThrow({ where: { id: shipment.id } });
      expect(saved).toMatchObject({ status: "received", receivedById: admin.userId });
      expect(saved.receivedAt).not.toBeNull();
      // Masuk outlet bertanggal sama dengan tanggal kirim.
      const incoming = await tx.stockMovement.findMany({
        where: { warehouseId: outlet.id, type: "shipment_in" },
      });
      expect(incoming.every((row) => row.date.getTime() === shipment.date.getTime())).toBe(true);
      // Tercatat di Riwayat Aktivitas sebagai perubahan status (sesudah log Kirim).
      const log = await tx.auditLog.findFirstOrThrow({
        where: { tableName: "shipments", recordId: String(shipment.id), action: "update" },
        orderBy: { id: "desc" },
      });
      expect(log).toMatchObject({ changedById: admin.userId, reason: "Diterima outlet" });
    });
  });

  it("sesudah diterima, kiriman terkunci untuk diubah, dibatalkan, atau diterima ulang", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula, cup, shipment } = await setup(tx);
      const lines = [
        { itemId: gula.id, receivedQuantity: "10" },
        { itemId: cup.id, receivedQuantity: "50" },
      ];
      await receiveSent(tx, admin, shipment.id, { items: lines, note: null });
      await expect(
        updateShipment(tx, boss, shipment.id, {
          date: yesterday,
          toWarehouseId: outlet.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "5" }],
        }),
      ).rejects.toMatchObject({ code: "SHIPMENT_RECEIVED" });
      await expect(cancelShipment(tx, boss, shipment.id, "Salah")).rejects.toMatchObject({
        code: "SHIPMENT_RECEIVED",
      });
      await expect(
        receiveSent(tx, admin, shipment.id, { items: lines, note: null }),
      ).rejects.toMatchObject({ code: "SHIPMENT_ALREADY_RECEIVED" });
    });
  });

  it("jumlah diterima tidak boleh lebih dari dikirim, dan harus diisi untuk semua barang", async () => {
    await inRollback(async (tx) => {
      const { admin, gula, cup, shipment } = await setup(tx);
      await expect(
        receiveSent(tx, admin, shipment.id, {
          items: [
            { itemId: gula.id, receivedQuantity: "11" },
            { itemId: cup.id, receivedQuantity: "50" },
          ],
          note: null,
        }),
      ).rejects.toMatchObject({ code: "INVALID_QUANTITY" });
      await expect(
        receiveSent(tx, admin, shipment.id, {
          items: [{ itemId: gula.id, receivedQuantity: "10" }],
          note: null,
        }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
      // Cup bersatuan pcs: harus bilangan bulat.
      await expect(
        receiveSent(tx, admin, shipment.id, {
          items: [
            { itemId: gula.id, receivedQuantity: "10" },
            { itemId: cup.id, receivedQuantity: "49.5" },
          ],
          note: "pecah",
        }),
      ).rejects.toMatchObject({ code: "QUANTITY_MUST_BE_WHOLE" });
    });
  });

  it("hanya admin outlet tujuan yang bisa menekan Diterima", async () => {
    await inRollback(async (tx) => {
      const { boss, gula, cup, shipment } = await setup(tx);
      const lines = [
        { itemId: gula.id, receivedQuantity: "10" },
        { itemId: cup.id, receivedQuantity: "50" },
      ];
      const otherOutlet = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      await expect(
        receiveSent(tx, otherOutlet, shipment.id, { items: lines, note: null }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        receiveSent(tx, boss, shipment.id, { items: lines, note: null }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });
});

describe("tanggal barang masuk stok outlet", () => {
  it("kiriman hari ini yang diterima setelah rekap hari ini terkirim masuk besok", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, pusat, outlet, gula, cup, shipment } = await setup(tx);
      // Kiriman kemarin diterima, lalu rekap hari ini dikirim: gula sisa 7 dari 10.
      await receiveSent(tx, admin, shipment.id, {
        items: [
          { itemId: gula.id, receivedQuantity: "10" },
          { itemId: cup.id, receivedQuantity: "50" },
        ],
        note: null,
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "7" }],
      });

      // Pemilik mengantar lagi malam ini, setelah outlet selesai menghitung.
      const late = await createShipment(tx, boss, {
        date: today,
        toWarehouseId: outlet.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "5" }],
      });
      await receiveSent(tx, admin, late.id, {
        items: [{ itemId: gula.id, receivedQuantity: "5" }],
        note: null,
      });
      const movement = await tx.stockMovement.findFirstOrThrow({
        where: { warehouseId: outlet.id, shipmentItem: { shipmentId: late.id } },
      });
      expect(fromDbDate(movement.date)).toBe(nextDateKey(today));
      // Pemakaian hari ini tetap 3 kg, tidak ikut bertambah oleh barang yang baru sampai.
      const usage = await tx.stockMovement.findFirstOrThrow({
        where: { warehouseId: outlet.id, itemId: gula.id, type: "usage" },
      });
      expect(usage.quantity.toString()).toBe("-3");
      expect((await getStockLevels(tx, pusat.id, today)).get(gula.id)).toBe("25");
    });
  });
});

describe("selisih kiriman", () => {
  it("barang kurang wajib beralasan, lalu Super Admin mengembalikan selisihnya ke Pusat", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, pusat, outlet, gula, cup, shipment, level } = await setup(tx);
      const lines = [
        { itemId: gula.id, receivedQuantity: "8" },
        { itemId: cup.id, receivedQuantity: "50" },
      ];
      await expect(
        receiveSent(tx, admin, shipment.id, { items: lines, note: "" }),
      ).rejects.toMatchObject({ code: "SHORTFALL_NOTE_REQUIRED" });
      await receiveSent(tx, admin, shipment.id, { items: lines, note: "Tertinggal di mobil" });
      // Pusat sudah berkurang 10 kg saat dikirim; selisih 2 kg tidak tercatat di gudang mana pun.
      expect(await level(outlet.id, gula.id)).toBe("8");
      expect(await level(pusat.id, gula.id)).toBe("30");

      // Muncul di daftar hal yang perlu ditindaklanjuti Super Admin.
      const attention = await getAttentionItems(tx, boss, today);
      expect(attention).toContainEqual(
        expect.objectContaining({ kind: "shipment_shortfall", shipmentId: shipment.id }),
      );

      const line = await tx.shipmentItem.findFirstOrThrow({
        where: { shipmentId: shipment.id, itemId: gula.id },
      });
      // Kembali ke Pusat: selisih 2 kg masuk lagi ke stok Pusat pada hari keputusan.
      await resolveShortfall(tx, boss, line.id, { action: "returned", note: null });
      expect(await level(pusat.id, gula.id)).toBe("32");
      expect(await level(outlet.id, gula.id)).toBe("8");
      const back = await tx.stockMovement.findFirstOrThrow({
        where: { warehouseId: pusat.id, shipmentItemId: line.id, type: "shipment_in" },
      });
      expect(fromDbDate(back.date)).toBe(today);
      expect(back.quantity.toString()).toBe("2");
      await expect(
        resolveShortfall(tx, boss, line.id, { action: "lost", note: "hilang" }),
      ).rejects.toMatchObject({ code: "SHORTFALL_RESOLVED" });
      const after = await getAttentionItems(tx, boss, today);
      expect(after.some((item) => item.kind === "shipment_shortfall")).toBe(false);
    });
  });

  it("selisih yang dicatat hilang wajib beralasan dan tidak mengubah stok", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, pusat, outlet, gula, cup, shipment, level } = await setup(tx);
      await receiveSent(tx, admin, shipment.id, {
        items: [
          { itemId: gula.id, receivedQuantity: "10" },
          { itemId: cup.id, receivedQuantity: "45" },
        ],
        note: "5 cup penyok",
      });
      expect(await level(pusat.id, cup.id)).toBe("50");
      const line = await tx.shipmentItem.findFirstOrThrow({
        where: { shipmentId: shipment.id, itemId: cup.id },
      });
      await expect(
        resolveShortfall(tx, boss, line.id, { action: "lost", note: null }),
      ).rejects.toMatchObject({ code: "REASON_REQUIRED" });
      await expect(
        resolveShortfall(tx, admin, line.id, { action: "lost", note: "penyok" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await resolveShortfall(tx, boss, line.id, { action: "lost", note: "Penyok, dibuang" });
      // Barangnya sudah keluar dari Pusat saat dikirim, jadi tidak ada mutasi baru.
      expect(await level(pusat.id, cup.id)).toBe("50");
      expect(
        await tx.stockMovement.count({ where: { warehouseId: pusat.id, shipmentItemId: line.id } }),
      ).toBe(1);
      expect(await level(outlet.id, cup.id)).toBe("45");
      expect(await tx.shipmentItem.findUniqueOrThrow({ where: { id: line.id } })).toMatchObject({
        shortfallAction: "lost",
        resolvedById: boss.userId,
      });
    });
  });

  it("kiriman sebelum hari ini yang belum diterima muncul di notifikasi Super Admin", async () => {
    await inRollback(async (tx) => {
      const { boss, shipment } = await setup(tx);
      // Masih disiapkan: diingatkan untuk menekan Kirim.
      expect(await getAttentionItems(tx, boss, today)).toContainEqual(
        expect.objectContaining({ kind: "shipment_unsent", shipmentId: shipment.id }),
      );
      // Dikirim kemarin dan belum diterima: diingatkan mulai pukul 08.00 hari ini.
      await dispatchShipment(tx, boss, shipment.id, SIGNED_DISPATCH);
      await tx.shipment.update({
        where: { id: shipment.id },
        data: { shippedAt: zonedDateTime(yesterday, "15:00") },
      });
      expect(
        await getAttentionItems(tx, boss, today, zonedDateTime(today, "09:00")),
      ).toContainEqual(
        expect.objectContaining({ kind: "shipment_pending", shipmentId: shipment.id }),
      );
    });
  });
});

describe("pembelian langsung ke outlet", () => {
  // Outlet uji tanpa kiriman: pemilik belanja 6 kg gula untuk Pusat dan 4 kg gula + 20 cup untuk
  // outlet dalam satu nota.
  async function buy(tx: Tx) {
    const base = await createTestOutlet(tx);
    const { boss, pusat, outlet, gula, cup } = base;
    const input = {
      date: yesterday,
      paidById: boss.userId,
      note: null,
      receipts: [{ fileId: "uji/nota-langsung.jpg", fileName: "nota.jpg" }],
      items: [
        { itemId: gula.id, warehouseId: pusat.id, quantity: "6", store: null },
        { itemId: gula.id, warehouseId: outlet.id, quantity: "4", store: null },
        { itemId: cup.id, warehouseId: outlet.id, quantity: "20", store: null },
      ],
    };
    const purchase = await createPurchase(tx, boss, input);
    const level = async (warehouseId: number, itemId: number) =>
      (await getStockLevels(tx, warehouseId, today)).get(itemId);
    const shipmentOf = () =>
      tx.shipment.findFirstOrThrow({
        where: { purchaseId: purchase.id },
        include: { items: true },
      });
    return { ...base, purchase, input, level, shipmentOf };
  }

  it("barang untuk outlet menjadi kiriman disiapkan dan tidak melewati stok Pusat", async () => {
    await inRollback(async (tx) => {
      const { admin, pusat, outlet, gula, cup, level, shipmentOf } = await buy(tx);
      expect(await level(pusat.id, gula.id)).toBe("6");
      expect(await level(outlet.id, gula.id)).toBeUndefined();
      const shipment = await shipmentOf();
      // Tetap ditandatangani saat Kirim seperti kiriman lain (keputusan 18 Desember 2026).
      expect(shipment).toMatchObject({ status: "prepared", toWarehouseId: outlet.id });
      expect(shipment.items).toHaveLength(2);
      expect(shipment.items.every((line) => line.purchaseItemId !== null)).toBe(true);
      // Tidak ada mutasi keluar Pusat untuk kiriman dari pembelian.
      expect(
        await tx.stockMovement.count({ where: { shipmentItem: { shipmentId: shipment.id } } }),
      ).toBe(0);

      await receiveSent(tx, admin, shipment.id, {
        items: [
          { itemId: gula.id, receivedQuantity: "4" },
          { itemId: cup.id, receivedQuantity: "20" },
        ],
        note: null,
      });
      expect(await level(outlet.id, gula.id)).toBe("4");
      expect(await level(outlet.id, cup.id)).toBe("20");
      expect(await level(pusat.id, gula.id)).toBe("6");
    });
  });

  it("kiriman dari pembelian hanya bisa diubah lewat pembeliannya", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, gula, purchase, input, shipmentOf } = await buy(tx);
      const shipment = await shipmentOf();
      await expect(
        updateShipment(tx, boss, shipment.id, {
          date: yesterday,
          toWarehouseId: outlet.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "1" }],
        }),
      ).rejects.toMatchObject({ code: "SHIPMENT_FROM_PURCHASE" });
      await expect(cancelShipment(tx, boss, shipment.id, "Salah")).rejects.toMatchObject({
        code: "SHIPMENT_FROM_PURCHASE",
      });

      // Selama masih disiapkan, mengubah pembelian membuat ulang kirimannya.
      const receipts = await tx.purchaseReceipt.findMany({ where: { purchaseId: purchase.id } });
      await updatePurchase(tx, boss, purchase.id, {
        ...input,
        receipts,
        items: input.items.map((line) =>
          line.warehouseId === outlet.id && line.itemId === gula.id
            ? { ...line, quantity: "5" }
            : line,
        ),
      });
      const recreated = await shipmentOf();
      expect(recreated.status).toBe("prepared");
      expect(recreated.items.find((line) => line.itemId === gula.id)?.quantity.toString()).toBe(
        "5",
      );
      expect(await tx.shipment.count({ where: { purchaseId: purchase.id } })).toBe(1);

      // Setelah ditandatangani dan dikirim, barang ke outlet itu terkunci.
      await dispatchShipment(tx, boss, recreated.id, SIGNED_DISPATCH);
      await expect(
        updatePurchase(tx, boss, purchase.id, {
          ...input,
          receipts,
          items: input.items.map((line) =>
            line.warehouseId === outlet.id && line.itemId === gula.id
              ? { ...line, quantity: "3" }
              : line,
          ),
        }),
      ).rejects.toMatchObject({ code: "PURCHASE_ITEMS_RECEIVED" });
    });
  });

  it("setelah diterima, barang outlet di pembelian terkunci tetapi nota dan barang Pusat masih bisa diubah", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, pusat, outlet, gula, cup, purchase, input, level, shipmentOf } =
        await buy(tx);
      const shipment = await shipmentOf();
      await receiveSent(tx, admin, shipment.id, {
        items: [
          { itemId: gula.id, receivedQuantity: "4" },
          { itemId: cup.id, receivedQuantity: "20" },
        ],
        note: null,
      });
      // Form ubah memakai daftar ini untuk mengunci barang ke outlet yang sudah menerima.
      const detail = await getPurchaseDetail(tx, boss, purchase.id);
      expect(detail?.receivedWarehouseIds).toEqual([outlet.id]);
      const receipts = (
        await tx.purchaseReceipt.findMany({ where: { purchaseId: purchase.id } })
      ).map((r) => ({ ...r }));

      await expect(
        updatePurchase(tx, boss, purchase.id, {
          ...input,
          receipts,
          items: input.items.map((line) =>
            line.warehouseId === outlet.id && line.itemId === cup.id
              ? { ...line, quantity: "25" }
              : line,
          ),
        }),
      ).rejects.toMatchObject({ code: "PURCHASE_ITEMS_RECEIVED" });

      await updatePurchase(tx, boss, purchase.id, {
        ...input,
        receipts,
        items: input.items.map((line) =>
          line.warehouseId === pusat.id ? { ...line, quantity: "7" } : line,
        ),
      });
      expect(await level(pusat.id, gula.id)).toBe("7");
      expect(await level(outlet.id, cup.id)).toBe("20");
      // Kiriman yang sudah diterima tidak dibuat ulang.
      const kept = await shipmentOf();
      expect(kept).toMatchObject({ id: shipment.id, status: "received" });
    });
  });

  it("selisih dari pembelian bisa dibawa pulang ke Pusat bila barangnya terdaftar di Pusat", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, pusat, outlet, gula, cup, level, shipmentOf } = await buy(tx);
      const shipment = await shipmentOf();
      await receiveSent(tx, admin, shipment.id, {
        items: [
          { itemId: gula.id, receivedQuantity: "3" },
          { itemId: cup.id, receivedQuantity: "15" },
        ],
        note: "Sebagian disimpan di rumah",
      });
      const gulaLine = shipment.items.find((line) => line.itemId === gula.id)!;
      await resolveShortfall(tx, boss, gulaLine.id, { action: "returned", note: null });
      expect(await level(pusat.id, gula.id)).toBe("7");
      expect(await level(outlet.id, gula.id)).toBe("3");

      await tx.warehouseItem.delete({
        where: { itemId_warehouseId: { itemId: cup.id, warehouseId: pusat.id } },
      });
      const cupLine = shipment.items.find((line) => line.itemId === cup.id)!;
      await expect(
        resolveShortfall(tx, boss, cupLine.id, { action: "returned", note: null }),
      ).rejects.toMatchObject({ code: "ITEM_NOT_REGISTERED" });
    });
  });
});
