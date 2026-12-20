import { expect } from "vitest";

import type { UserContext } from "@/server/auth/current-user";
import { db, type Tx } from "@/server/db";
import { dispatchShipment, receiveShipment } from "@/server/services/shipments";
import { toDbDate, type DateKey } from "@/server/time";

class Rollback extends Error {}

// Menjalankan tes di dalam transaksi yang selalu dibatalkan, jadi database uji kembali bersih.
export async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await expect(
    db.$transaction(
      async (tx) => {
        // Persiapan uji e2e (npm run db:tandai-stok-awal) menandai stok awal Pusat dan outlet di
        // database uji yang sama. Tes integrasi ditulis untuk data contoh tanpa stok awal, jadi
        // penanda itu dibuang di dalam transaksi ini (ikut dibatalkan, data e2e tetap utuh).
        await tx.countSession.deleteMany({ where: { type: "opening" } });
        await fn(tx);
        throw new Rollback();
      },
      { timeout: 20_000 },
    ),
  ).rejects.toBeInstanceOf(Rollback);
}

export async function contextFor(tx: Tx, email: string): Promise<UserContext> {
  const user = await tx.user.findUniqueOrThrow({
    where: { email },
    include: { warehouse: { include: { business: true } } },
  });
  const warehouse = user.warehouse;
  const business = warehouse?.business ?? null;
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    businessId: business?.id ?? null,
    businessName: business?.name ?? null,
    warehouseId: warehouse?.id ?? null,
    warehouseName: warehouse?.name ?? null,
  };
}

export const SUPER_EMAIL = "fasya@example.com";
export const TOSTII_ADMIN_EMAIL = "admin.tostii@example.com";

// Membuat satu pembelian kecil supaya barang punya mutasi stok.
export async function addPurchaseMovement(
  tx: Tx,
  input: { userId: number; itemId: number; warehouseId: number; quantity: string; date: string },
) {
  const date = new Date(`${input.date}T00:00:00.000Z`);
  const purchase = await tx.purchase.create({
    data: { date, createdById: input.userId },
  });
  const line = await tx.purchaseItem.create({
    data: {
      purchaseId: purchase.id,
      itemId: input.itemId,
      warehouseId: input.warehouseId,
      quantity: input.quantity,
    },
  });
  await tx.stockMovement.create({
    data: {
      date,
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      quantity: input.quantity,
      type: "purchase",
      purchaseItemId: line.id,
    },
  });
}

// Outlet baru khusus satu tes, lengkap dengan admin dan dua barang, supaya tidak terpengaruh
// data dari pengujian browser di database uji. Satu usaha hanya punya satu outlet, jadi usahanya
// juga baru.
export async function createTestOutlet(tx: Tx) {
  const business = await tx.business.create({ data: { name: "Usaha uji" } });
  const outlet = await tx.warehouse.create({
    data: { name: "Outlet uji", type: "outlet", businessId: business.id },
  });
  const account = await tx.user.create({
    data: {
      name: "Admin uji",
      email: "admin.uji@example.com",
      passwordHash: "x",
      role: "outlet_admin",
      warehouseId: outlet.id,
    },
  });
  const category = await tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } });
  const gula = await tx.item.create({
    data: { code: "UJI-C-GULA", name: "Gula uji", categoryId: category.id, unit: "kg" },
  });
  const cup = await tx.item.create({
    data: { code: "UJI-C-CUP", name: "Cup uji", categoryId: category.id, unit: "pcs" },
  });
  const pusat = await tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } });
  await tx.warehouseItem.createMany({
    data: [gula, cup].flatMap((item) => [
      { itemId: item.id, warehouseId: outlet.id },
      { itemId: item.id, warehouseId: pusat.id },
    ]),
  });
  const admin = await contextFor(tx, account.email);
  const boss = await contextFor(tx, SUPER_EMAIL);
  return { admin, boss, outlet, pusat, gula, cup };
}

// Tanda tangan contoh (PNG 1×1) untuk pengirim, pengantar, dan penerima.
export const SIGNATURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

// Kirim yang sudah ditandatangani: pengirim mengantar sendiri, jadi pengantar sama dengan pengirim.
export const SIGNED_DISPATCH = { sender: { name: "Fasya", signature: SIGNATURE }, carrier: null };

export const RECEIVER = { name: "Budi", signature: SIGNATURE };

type ReceiveInput = Parameters<typeof receiveShipment>[3];

// Kiriman dari Pusat dimulai "disiapkan" dan baru bisa diterima setelah Super Admin menekan Kirim.
// Pembantu tes: tekan Kirim dulu (bila masih disiapkan), lalu terima seperti biasa. Tanda tangan
// penerima diisi contoh bila tes tidak memberikannya.
export async function receiveSent(
  tx: Tx,
  user: Parameters<typeof receiveShipment>[1],
  shipmentId: number,
  input: Omit<ReceiveInput, "receiver"> & { receiver?: ReceiveInput["receiver"] },
) {
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    select: { status: true },
  });
  if (shipment?.status === "prepared") {
    await dispatchShipment(tx, await contextFor(tx, SUPER_EMAIL), shipmentId, SIGNED_DISPATCH);
  }
  return receiveShipment(tx, user, shipmentId, { ...input, receiver: input.receiver ?? RECEIVER });
}

// Rekap harian lampau langsung ke database (admin outlet hanya boleh hari ini dan kemarin).
// Panggil recalculateFrom sesudahnya supaya mutasi pemakaiannya terbentuk.
export async function pastCount(
  tx: Tx,
  input: { warehouseId: number; itemId: number; userId: number; date: DateKey; physical: string },
) {
  await tx.countSession.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      type: "daily",
      status: "completed",
      completedById: input.userId,
      completedAt: new Date(),
    },
  });
  await tx.stockCount.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      type: "daily",
      physicalQuantity: input.physical,
      createdById: input.userId,
    },
  });
}
