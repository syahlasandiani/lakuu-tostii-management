// Penanda stok awal untuk data lama: gudang yang sudah punya mutasi tetapi tidak pernah diatur stok
// awalnya (data uji e2e, atau database pengembangan dari sebelum fitur stok awal) dicatat sudah
// mulai pada tanggal mutasi pertamanya. Jumlah stok tidak diubah: tidak ada hitung fisik maupun
// mutasi baru, hanya sesi stok awal sebagai penanda. Gudang tanpa mutasi tidak disentuh, jadi tetap
// diatur lewat form Atur Stok Awal. Aman dijalankan berulang.
// Jalankan: npm run db:tandai-stok-awal
import "dotenv/config";

import { db } from "@/server/db";

async function main() {
  const admin = await db.user.findFirst({
    where: { role: "super_admin", isActive: true },
    orderBy: { id: "asc" },
  });
  if (!admin) throw new Error("Belum ada akun Super Admin. Jalankan npx prisma db seed dulu.");

  const warehouses = await db.warehouse.findMany({
    where: { countSessions: { none: { type: "opening" } }, stockMovements: { some: {} } },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  for (const warehouse of warehouses) {
    const first = await db.stockMovement.findFirst({
      where: { warehouseId: warehouse.id },
      orderBy: { date: "asc" },
      select: { date: true },
    });
    if (!first) continue;
    await db.countSession.create({
      data: {
        date: first.date,
        warehouseId: warehouse.id,
        type: "opening",
        status: "completed",
        completedById: admin.id,
        completedAt: new Date(),
      },
    });
    console.log(`✓ ${warehouse.name}: ditandai mulai ${first.date.toISOString().slice(0, 10)}`);
  }
  if (warehouses.length === 0) console.log("Semua gudang yang punya mutasi sudah punya stok awal.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
