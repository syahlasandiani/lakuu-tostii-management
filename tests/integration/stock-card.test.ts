import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getStockCard, getStockCardSummary } from "@/server/dto/stock-card";
import { getDeliveryNote } from "@/server/services/shipment-queries";
import { createShipment, receiveShipment, resolveShortfall } from "@/server/services/shipments";
import { getStockLevels } from "@/server/services/stock";
import { previousDateKey, todayKey } from "@/server/time";
import {
  addPurchaseMovement,
  contextFor,
  createTestOutlet,
  inRollback,
  TOSTII_ADMIN_EMAIL,
} from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);

// Gula uji: dibeli 40 kg ke Pusat kemarin, dikirim 10 kg ke outlet uji (dibawa "Fasya"), hari ini
// diterima 8 kg, lalu selisih 2 kg dibawa kembali ke Pusat.
async function setup(tx: Tx) {
  const base = await createTestOutlet(tx);
  const { boss, admin, pusat, outlet, gula } = base;
  await addPurchaseMovement(tx, {
    userId: boss.userId,
    itemId: gula.id,
    warehouseId: pusat.id,
    quantity: "40",
    date: yesterday,
  });
  const shipment = await createShipment(tx, boss, {
    date: yesterday,
    toWarehouseId: outlet.id,
    note: null,
    carrierName: "Fasya",
    items: [{ itemId: gula.id, quantity: "10" }],
  });
  await receiveShipment(tx, admin, shipment.id, {
    items: [{ itemId: gula.id, receivedQuantity: "8" }],
    note: "2 kg tumpah",
  });
  const line = await tx.shipmentItem.findFirstOrThrow({ where: { shipmentId: shipment.id } });
  await resolveShortfall(tx, boss, line.id, { action: "returned", note: null });
  return { ...base, shipment };
}

describe("kartu stok", () => {
  it("mencatat setiap mutasi berurutan dengan saldo berjalan yang sama dengan stok", async () => {
    await inRollback(async (tx) => {
      const { boss, pusat, outlet, gula } = await setup(tx);

      const central = await getStockCard(tx, boss, pusat.id, gula.id, yesterday, today);
      expect(central).not.toBeNull();
      expect(central!.opening).toBe("0");
      expect(
        central!.entries.map((entry) => [entry.type, entry.in, entry.out, entry.balance]),
      ).toEqual([
        // Pusat berkurang pada tanggal kirim sebesar yang dikirim; selisih kembali hari ini.
        ["purchase", "40", null, "40"],
        ["shipment_out", null, "10", "30"],
        ["shipment_in", "2", null, "32"],
      ]);
      expect(central!.entries[1].date).toBe(yesterday);
      expect(central!.entries[2].date).toBe(today);
      expect(central!.entries[1].label).toBe("Kirim ke Outlet uji");
      expect(central!.entries[2].label).toBe("Masuk dari selisih kiriman ke Outlet uji");
      expect(central!.entries[1].reference).toMatch(/^SJ-\d{4}-\d{4}$/);
      expect(central!.entries[2].reference).toBe(central!.entries[1].reference);
      expect(central!.closing).toBe((await getStockLevels(tx, pusat.id, today)).get(gula.id));

      const store = await getStockCard(tx, boss, outlet.id, gula.id, yesterday, today);
      expect(store!.entries.map((entry) => [entry.label, entry.in, entry.balance])).toEqual([
        ["Terima kiriman dari Pusat", "8", "8"],
      ]);
    });
  });

  it("ringkasan per gudang memuat saldo awal, masuk, keluar, dan saldo akhir", async () => {
    await inRollback(async (tx) => {
      const { boss, pusat, outlet, gula, cup } = await setup(tx);
      const central = await getStockCardSummary(tx, boss, pusat.id, today, today);
      // Rentang hanya hari ini: pembelian dan kiriman kemarin masuk ke saldo awal.
      expect(central.find((row) => row.itemId === gula.id)).toMatchObject({
        opening: "30",
        in: "2",
        out: "0",
        closing: "32",
        movements: 1,
      });
      const store = await getStockCardSummary(tx, boss, outlet.id, yesterday, today);
      expect(store.find((row) => row.itemId === gula.id)).toMatchObject({
        opening: "0",
        in: "8",
        out: "0",
        closing: "8",
        movements: 1,
      });
      // Barang terdaftar tanpa mutasi tetap tampil dengan angka nol.
      expect(store.find((row) => row.itemId === cup.id)).toMatchObject({ closing: "0" });
    });
  });

  it("hanya untuk Super Admin", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula } = await setup(tx);
      await expect(getStockCard(tx, admin, outlet.id, gula.id, yesterday, today)).rejects.toThrow();
      await expect(getStockCardSummary(tx, admin, outlet.id, yesterday, today)).rejects.toThrow();
    });
  });
});

describe("surat jalan", () => {
  it("memuat nomor, pembawa, dan jumlah diterima tanpa harga, hanya untuk outlet tujuan", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, shipment } = await setup(tx);

      const forBoss = await getDeliveryNote(tx, boss, shipment.id);
      expect(forBoss).toMatchObject({
        carrierName: "Fasya",
        destination: "Outlet uji",
        origin: "Gudang Pusat",
        status: "shortfall_done",
        receiptNote: "2 kg tumpah",
      });
      expect(forBoss!.number).toMatch(
        new RegExp(`^SJ-\\d{4}-${String(shipment.id).padStart(4, "0")}$`),
      );
      expect(forBoss!.items).toEqual([
        { code: "UJI-C-GULA", name: "Gula uji", unit: "kg", quantity: "10", receivedQuantity: "8" },
      ]);
      // Tidak ada kunci harga atau nilai di data surat jalan.
      expect(JSON.stringify(forBoss)).not.toMatch(/price|value|amount|harga|nilai/i);

      expect(await getDeliveryNote(tx, admin, shipment.id)).not.toBeNull();
      // Admin outlet lain tidak bisa membuka kiriman yang bukan untuk outletnya.
      const other = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      expect(await getDeliveryNote(tx, other, shipment.id)).toBeNull();
    });
  });
});
