import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getAttentionItems, getOutletAttentionItems } from "@/server/services/attention";
import { listAuditLogs } from "@/server/services/audit-queries";
import { cancelShipment, createShipment, dispatchShipment } from "@/server/services/shipments";
import { setOpeningStock } from "@/server/services/counts";
import { getStockLevels } from "@/server/services/stock";
import {
  getOutletRequest,
  getRequestFormOptions,
  getStockRequestDetail,
  listOutletRequests,
} from "@/server/services/stock-request-queries";
import {
  cancelStockRequest,
  createStockRequest,
  rejectStockRequest,
} from "@/server/services/stock-requests";
import { previousDateKey, todayKey, zonedDateTime } from "@/server/time";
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

// Outlet uji dengan stok Pusat 40 kg gula dan 100 cup, lalu satu permintaan 10 kg gula dan 60 cup.
async function setup(tx: Tx) {
  const base = await createTestOutlet(tx);
  const { boss, admin, pusat, gula, cup } = base;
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
  const request = await createStockRequest(tx, admin, {
    note: "Untuk acara Sabtu",
    items: [
      { itemId: gula.id, quantity: "10" },
      { itemId: cup.id, quantity: "60" },
    ],
  });
  const level = async (warehouseId: number, itemId: number) =>
    (await getStockLevels(tx, warehouseId, today)).get(itemId);
  return { ...base, request, level };
}

describe("permintaan stok dari admin outlet", () => {
  it("permintaan baru menunggu, tidak mengubah stok, dan muncul di notifikasi Super Admin", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, pusat, outlet, gula, request, level } = await setup(tx);
      expect(request.status).toBe("pending");
      expect(await level(pusat.id, gula.id)).toBe("40");
      expect(await level(outlet.id, gula.id)).toBeUndefined();

      const attention = await getAttentionItems(tx, boss, today);
      expect(attention).toContainEqual({
        kind: "stock_request",
        requestId: request.id,
        outletName: outlet.name,
        itemCount: 2,
      });
      const rows = await listOutletRequests(tx, admin, today);
      expect(rows.map((row) => row.id)).toEqual([request.id]);
    });
  });

  it("hanya barang yang terdaftar di outlet dan di Pusat yang boleh diminta", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, outlet } = await setup(tx);
      const category = await tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } });
      // Terdaftar di outlet saja, tidak di Pusat.
      const local = await tx.item.create({
        data: {
          code: "UJI-C-LOKAL",
          name: "Barang lokal uji",
          categoryId: category.id,
          unit: "kg",
        },
      });
      await tx.warehouseItem.create({ data: { itemId: local.id, warehouseId: outlet.id } });

      await expect(
        createStockRequest(tx, admin, { note: null, items: [{ itemId: local.id, quantity: "1" }] }),
      ).rejects.toMatchObject({ code: "ITEM_NOT_REGISTERED" });
      const options = await getRequestFormOptions(tx, admin, today);
      expect(options.map((item) => item.id)).not.toContain(local.id);
      // Super Admin tidak membuat permintaan; ia langsung mengirim.
      await expect(
        createStockRequest(tx, boss, { note: null, items: [{ itemId: local.id, quantity: "1" }] }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });

  it("Super Admin menyetujui dengan jumlah lain lewat kiriman; Pusat berkurang saat dikirim", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, pusat, outlet, gula, cup, request, level } = await setup(tx);
      // Gula dikirim 6 dari 10 kg, cup dibuang dari kiriman.
      const shipment = await createShipment(
        tx,
        boss,
        {
          date: today,
          toWarehouseId: outlet.id,
          note: null,
          carrierName: "Budi",
          items: [{ itemId: gula.id, quantity: "6" }],
        },
        { requestId: request.id },
      );
      const detail = await getStockRequestDetail(tx, boss, request.id, today);
      expect(detail?.status).toBe("approved");
      expect(detail?.shipment?.id).toBe(shipment.id);
      expect(detail?.items.map((line) => [line.itemId, line.approvedQuantity])).toEqual([
        [gula.id, "6"],
        [cup.id, "0"],
      ]);
      expect(await level(pusat.id, gula.id)).toBe("34");
      expect(await level(outlet.id, gula.id)).toBeUndefined();

      await receiveSent(tx, admin, shipment.id, {
        items: [{ itemId: gula.id, receivedQuantity: "6" }],
        note: null,
      });
      expect(await level(pusat.id, gula.id)).toBe("34");
      expect(await level(outlet.id, gula.id)).toBe("6");
      // Sudah disetujui: tidak bisa dibatalkan atau disetujui lagi.
      await expect(cancelStockRequest(tx, admin, request.id)).rejects.toMatchObject({
        code: "REQUEST_DECIDED",
      });
    });
  });

  it("kiriman untuk permintaan harus ke outlet peminta", async () => {
    await inRollback(async (tx) => {
      const { boss, gula, request } = await setup(tx);
      const tostii = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      await tx.warehouseItem.upsert({
        where: { itemId_warehouseId: { itemId: gula.id, warehouseId: tostii.warehouseId! } },
        create: { itemId: gula.id, warehouseId: tostii.warehouseId! },
        update: {},
      });
      await expect(
        createShipment(
          tx,
          boss,
          {
            date: today,
            toWarehouseId: tostii.warehouseId!,
            note: null,
            carrierName: "Budi",
            items: [{ itemId: gula.id, quantity: "1" }],
          },
          { requestId: request.id },
        ),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    });
  });

  it("penolakan wajib beralasan; outlet lain tidak bisa melihat atau membatalkan", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, request } = await setup(tx);
      const tostii = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      expect(await getOutletRequest(tx, tostii, request.id, today)).toBeNull();
      await expect(cancelStockRequest(tx, tostii, request.id)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });

      await expect(rejectStockRequest(tx, boss, request.id, " ")).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
      await rejectStockRequest(tx, boss, request.id, "Stok Pusat sedang kosong");
      const detail = await getOutletRequest(tx, admin, request.id, today);
      expect(detail?.status).toBe("rejected");
      expect(detail?.decisionNote).toBe("Stok Pusat sedang kosong");
      await expect(cancelStockRequest(tx, admin, request.id)).rejects.toMatchObject({
        code: "REQUEST_DECIDED",
      });
    });
  });

  it("admin outlet membatalkan permintaan yang masih menunggu", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, request } = await setup(tx);
      await cancelStockRequest(tx, admin, request.id);
      const detail = await getStockRequestDetail(tx, boss, request.id, today);
      expect(detail?.status).toBe("cancelled");
      await expect(rejectStockRequest(tx, boss, request.id, "Terlambat")).rejects.toMatchObject({
        code: "REQUEST_DECIDED",
      });
    });
  });

  it("kiriman yang dibatalkan membuat permintaannya kembali menunggu", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, gula, request } = await setup(tx);
      const shipment = await createShipment(
        tx,
        boss,
        {
          date: today,
          toWarehouseId: outlet.id,
          note: null,
          carrierName: "Budi",
          items: [{ itemId: gula.id, quantity: "10" }],
        },
        { requestId: request.id },
      );
      await cancelShipment(tx, boss, shipment.id, "Salah tanggal");
      const detail = await getStockRequestDetail(tx, boss, request.id, today);
      expect(detail?.status).toBe("pending");
      expect(detail?.shipment).toBeNull();
      expect(detail?.decidedBy).toBeNull();
    });
  });
});

describe("Riwayat Aktivitas admin outlet", () => {
  it("hanya berisi rekap stok, kiriman, dan permintaan outletnya sendiri, oleh siapa pun", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, outlet, gula, request } = await setup(tx);
      const shipment = await createShipment(
        tx,
        boss,
        {
          date: today,
          toWarehouseId: outlet.id,
          note: null,
          carrierName: "Budi",
          items: [{ itemId: gula.id, quantity: "10" }],
        },
        { requestId: request.id },
      );

      const page = await listAuditLogs(tx, admin, {});
      expect(page.rows.length).toBeGreaterThanOrEqual(3);
      expect(new Set(page.rows.map((row) => row.warehouseId))).toEqual(new Set([outlet.id]));
      expect(page.rows.map((row) => [row.tableName, row.recordId])).toEqual(
        expect.arrayContaining([
          ["stock_requests", String(request.id)],
          ["shipments", String(shipment.id)],
        ]),
      );
      // Pembelian ke Pusat di setup (berisi harga) dan data master tidak ikut.
      expect(
        page.rows.every((row) =>
          ["count_sessions", "stock_counts", "shipments", "stock_requests"].includes(row.tableName),
        ),
      ).toBe(true);
      // Saringan jenis data di luar daftar itu diabaikan, tidak membuka log lain.
      const sneaky = await listAuditLogs(tx, admin, { table: "purchases" });
      expect(sneaky.rows.every((row) => row.warehouseId === outlet.id)).toBe(true);

      // Admin outlet lain tidak melihat log outlet ini.
      const tostii = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      const other = await listAuditLogs(tx, tostii, {});
      expect(other.rows.some((row) => row.warehouseId === outlet.id)).toBe(false);
    });
  });
});

describe("lonceng notifikasi admin outlet", () => {
  it("hari pertama dipakai (stok awal hari ini): rekap kemarin tidak dianggap terlambat", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, outlet, gula, cup } = await setup(tx);
      const kinds = async () =>
        (await getOutletAttentionItems(tx, admin, today, zonedDateTime(today, "12:00"))).map(
          (item) => item.kind,
        );
      // Belum ada stok awal sama sekali: outlet belum mulai.
      expect(await kinds()).not.toContain("own_late_report");
      await setOpeningStock(tx, boss, {
        warehouseId: outlet.id,
        date: today,
        entries: [
          { itemId: gula.id, physicalQuantity: "1" },
          { itemId: cup.id, physicalQuantity: "1" },
        ],
      });
      expect(await kinds()).not.toContain("own_late_report");
    });
  });

  it("berisi kiriman ke outletnya yang belum diterima dan rekap kemarin yang belum dikirim", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, outlet, gula, cup } = await setup(tx);
      // Stok awal sebelum kemarin: rekap kemarin memang wajib dikirim.
      await setOpeningStock(tx, boss, {
        warehouseId: outlet.id,
        date: previousDateKey(yesterday),
        entries: [
          { itemId: gula.id, physicalQuantity: "1" },
          { itemId: cup.id, physicalQuantity: "1" },
        ],
      });
      const shipment = await createShipment(tx, boss, {
        date: today,
        toWarehouseId: outlet.id,
        note: null,
        carrierName: "Budi",
        items: [{ itemId: gula.id, quantity: "2" }],
      });
      // Masih disiapkan di Pusat: belum perlu diperiksa outlet, cukup kabar disiapkan.
      expect(
        (await getOutletAttentionItems(tx, admin, today, zonedDateTime(today, "12:00"))).map(
          (item) => item.kind,
        ),
      ).toEqual(["own_late_report", "shipment_prepared"]);
      await dispatchShipment(tx, boss, shipment.id, SIGNED_DISPATCH);
      // Jam tetap (siang) supaya pengingat Cek Stok malam tidak ikut muncul.
      const items = await getOutletAttentionItems(tx, admin, today, zonedDateTime(today, "12:00"));
      expect(items.map((item) => item.kind)).toEqual(["own_late_report", "incoming_shipment"]);
      expect(items[1]).toMatchObject({ shipmentId: shipment.id, date: today });
      // Super Admin memakai lonceng miliknya sendiri.
      await expect(getOutletAttentionItems(tx, boss, today)).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });
  });
});
