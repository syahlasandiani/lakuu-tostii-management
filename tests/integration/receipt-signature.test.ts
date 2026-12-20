import { describe, expect, it } from "vitest";

import { signShipmentReceiptAction } from "@/features/shipments/actions";
import type { Tx } from "@/server/db";
import { getDeliveryNote, listShipments } from "@/server/services/shipment-queries";
import { createShipment, signShipmentReceipt } from "@/server/services/shipments";
import { previousDateKey, todayKey } from "@/server/time";
import {
  addPurchaseMovement,
  contextFor,
  createTestOutlet,
  inRollback,
  TOSTII_ADMIN_EMAIL,
  receiveSent,
  SIGNATURE,
} from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);

// Kiriman lama: diterima sebelum tanda tangan wajib, jadi arsipnya masih kosong.
async function receiveOld(
  tx: Tx,
  admin: Parameters<typeof receiveSent>[1],
  shipmentId: number,
  itemId: number,
) {
  await receiveSent(tx, admin, shipmentId, {
    items: [{ itemId, receivedQuantity: "5" }],
    note: null,
  });
  await tx.shipment.update({
    where: { id: shipmentId },
    data: { receiverName: null, receiverSignature: null, signedAt: null },
  });
}

async function setup(tx: Tx) {
  const base = await createTestOutlet(tx);
  const { boss, pusat, outlet, gula } = base;
  await addPurchaseMovement(tx, {
    userId: boss.userId,
    itemId: gula.id,
    warehouseId: pusat.id,
    quantity: "20",
    date: yesterday,
  });
  const shipment = await createShipment(tx, boss, {
    date: yesterday,
    toWarehouseId: outlet.id,
    note: null,
    carrierName: "Fasya",
    items: [{ itemId: gula.id, quantity: "5" }],
  });
  return { ...base, shipment };
}

describe("tanda tangan penerima (arsip penerimaan)", () => {
  it("tersimpan langsung saat Diterima, dan tidak bisa ditandatangani ulang", async () => {
    await inRollback(async (tx) => {
      const { admin, gula, shipment } = await setup(tx);
      await receiveSent(tx, admin, shipment.id, {
        items: [{ itemId: gula.id, receivedQuantity: "5" }],
        note: null,
        receiver: { name: "Budi", signature: SIGNATURE },
      });
      const saved = await tx.shipment.findUniqueOrThrow({ where: { id: shipment.id } });
      expect(saved).toMatchObject({
        status: "received",
        receiverName: "Budi",
        receiverSignature: SIGNATURE,
      });
      expect(saved.signedAt).not.toBeNull();
      await expect(
        signShipmentReceipt(tx, admin, shipment.id, { name: "Ani", signature: SIGNATURE }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    });
  });

  it("tanda tangan yang tidak terbaca menggagalkan penerimaan, stok tidak bertambah", async () => {
    await inRollback(async (tx) => {
      const { admin, gula, shipment } = await setup(tx);
      await expect(
        receiveSent(tx, admin, shipment.id, {
          items: [{ itemId: gula.id, receivedQuantity: "5" }],
          note: null,
          receiver: { name: "Budi", signature: "bukan-gambar" },
        }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
      const saved = await tx.shipment.findUniqueOrThrow({ where: { id: shipment.id } });
      expect(saved.status).toBe("in_transit");
    });
  });

  it("hanya setelah diterima, hanya sekali, dan hanya oleh outlet tujuan", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, gula, shipment } = await setup(tx);
      const sign = (user = admin) =>
        signShipmentReceipt(tx, user, shipment.id, { name: "Budi Santoso", signature: SIGNATURE });

      // Belum diterima: ditolak.
      await expect(sign()).rejects.toMatchObject({ code: "INVALID_INPUT" });

      await receiveOld(tx, admin, shipment.id, gula.id);
      // Admin outlet lain dan Super Admin tidak bisa menandatangani.
      await expect(sign(await contextFor(tx, TOSTII_ADMIN_EMAIL))).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      await expect(sign(boss)).rejects.toThrow();

      await sign();
      const saved = await tx.shipment.findUniqueOrThrow({ where: { id: shipment.id } });
      expect(saved).toMatchObject({ receiverName: "Budi Santoso", receiverSignature: SIGNATURE });
      expect(saved.signedAt).not.toBeNull();

      // Arsip tidak bisa ditimpa.
      await expect(sign()).rejects.toMatchObject({ code: "INVALID_INPUT" });

      const note = await getDeliveryNote(tx, boss, shipment.id);
      expect(note!.receiver).toMatchObject({ name: "Budi Santoso", signature: SIGNATURE });

      // Riwayat Aktivitas mencatat nama dan waktunya, tanpa gambar tanda tangan.
      const audit = await tx.auditLog.findFirstOrThrow({
        where: {
          tableName: "shipments",
          recordId: String(shipment.id),
          reason: { contains: "Tanda tangan" },
        },
      });
      expect(JSON.stringify(audit.newValues)).not.toContain("base64");
    });
  });

  it("menolak gambar yang bukan PNG", async () => {
    await inRollback(async (tx) => {
      const { admin, gula, shipment } = await setup(tx);
      await receiveOld(tx, admin, shipment.id, gula.id);
      await expect(
        signShipmentReceipt(tx, admin, shipment.id, {
          name: "Budi",
          signature: "data:text/html;base64,PGgxPg==",
        }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    });
  });

  it("nomor surat jalan berbeda untuk setiap pengiriman", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, gula } = await setup(tx);
      await createShipment(tx, boss, {
        date: yesterday,
        toWarehouseId: outlet.id,
        note: null,
        carrierName: "Fasya",
        items: [{ itemId: gula.id, quantity: "1" }],
      });
      const rows = await listShipments(tx, boss, { from: yesterday, to: today });
      const numbers = rows.map((row) => row.number);
      expect(new Set(numbers).size).toBe(numbers.length);
    });
  });
});

// Nama pada action dirapikan sebelum disimpan (tanpa database: action menolak lebih dulu).
describe("signShipmentReceiptAction", () => {
  it("menolak nama kosong dan tanda tangan kosong sebelum menyentuh database", async () => {
    expect(await signShipmentReceiptAction(1, "  ", SIGNATURE)).toMatchObject({ ok: false });
    expect(await signShipmentReceiptAction(1, "Budi", "")).toMatchObject({ ok: false });
  });
});
