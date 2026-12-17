// Stok awal contoh untuk semua gudang yang belum punya stok awal, supaya setelah database diisi
// ulang (npx prisma db seed) tidak perlu mengisi form Atur Stok Awal satu per satu.
// Jalankan: npm run db:stok-awal            (tanggal stok awal = hari ini)
//           npm run db:stok-awal 2026-11-01 (tanggal tertentu, tidak boleh di masa depan)
// Memakai layanan yang sama dengan form di aplikasi, jadi validasi dan Riwayat Aktivitas ikut
// tercatat. Gudang yang sudah punya stok awal atau riwayat stok dilewati. Hanya untuk pengembangan
// dan uji coba: jumlahnya angka contoh, bukan hasil hitung fisik.
import "dotenv/config";

import type { UserContext } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { setOpeningStock } from "@/server/services/counts";
import { todayKey, type DateKey } from "@/server/time";

// Jumlah dasar per satuan untuk outlet; Gudang Pusat tiga kali lipat.
const BASE: Record<string, number> = {
  pcs: 24,
  pack: 12,
  kg: 10,
  liter: 8,
  gram: 2000,
  ml: 1500,
};
const FACTORS = [0.5, 0.75, 1, 1.25, 1.5];

// Angka tetap per barang (dari kodenya), supaya hasilnya sama setiap kali dijalankan.
function sampleQuantity(code: string, unit: string, central: boolean) {
  const hash = [...code].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7);
  const base = BASE[unit] ?? 10;
  return String(Math.round(base * FACTORS[hash % FACTORS.length] * (central ? 3 : 1)));
}

async function main() {
  const date = (process.argv[2] ?? todayKey()) as DateKey;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Tanggal tidak valid: ${date}`);

  const admin = await db.user.findFirst({
    where: { role: "super_admin", isActive: true },
    orderBy: { id: "asc" },
  });
  if (!admin) throw new Error("Belum ada akun Super Admin. Jalankan npx prisma db seed dulu.");
  const user: UserContext = {
    userId: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
    mustChangePassword: false,
    businessId: null,
    businessName: null,
    warehouseId: null,
    warehouseName: null,
  };

  const warehouses = await db.warehouse.findMany({ orderBy: [{ type: "asc" }, { id: "asc" }] });
  for (const warehouse of warehouses) {
    const registered = await db.warehouseItem.findMany({
      where: { warehouseId: warehouse.id, item: { status: "active" } },
      select: { item: { select: { id: true, code: true, unit: true } } },
    });
    const entries = registered.map(({ item }) => ({
      itemId: item.id,
      physicalQuantity: sampleQuantity(item.code, item.unit, warehouse.type === "central"),
    }));
    try {
      await db.$transaction(
        (tx) => setOpeningStock(tx, user, { warehouseId: warehouse.id, date, entries }),
        { timeout: 120_000 },
      );
      console.log(`✓ ${warehouse.name}: stok awal ${entries.length} barang per ${date}`);
    } catch (error) {
      if (
        error instanceof BusinessError &&
        (error.code === "WAREHOUSE_HAS_HISTORY" || error.code === "OPENING_AFTER_MOVEMENT")
      ) {
        console.log(`- ${warehouse.name}: dilewati, ${error.message}`);
        continue;
      }
      throw error;
    }
  }
}

main()
  .catch((error) => {
    console.error(error instanceof BusinessError ? `${error.code}: ${error.message}` : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
