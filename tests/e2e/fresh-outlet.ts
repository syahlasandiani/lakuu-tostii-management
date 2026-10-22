// Dijalankan global-setup lewat tsx (Playwright tidak bisa memuat client Prisma secara langsung).
import { hash } from "@node-rs/argon2";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../src/generated/prisma/client";
import { pgConfig } from "../../src/server/db-config";

// Rekap stok hanya bisa dikirim sekali per outlet per hari, jadi setiap jalannya pengujian memakai
// outlet baru dengan semua barang contoh terdaftar dan satu admin outlet. Satu usaha hanya punya
// satu outlet, jadi usahanya juga baru.
async function main(url: string) {
  const db = new PrismaClient({ adapter: new PrismaPg(pgConfig(url)) });
  try {
    const id = Date.now().toString(36);
    const business = await db.business.create({ data: { name: `Usaha E2E ${id}` } });
    const outlet = await db.warehouse.create({
      // Titik outlet untuk tes absensi (payroll.spec.ts memalsukan lokasi browser di sekitarnya).
      data: {
        name: `Outlet E2E ${id}`,
        type: "outlet",
        businessId: business.id,
        latitude: "-7.050000",
        longitude: "110.440000",
        geofenceRadius: 150,
      },
    });
    const items = await db.item.findMany({
      where: { code: { in: ["BHN-001", "BHN-002", "KMS-001"] } },
    });
    await db.warehouseItem.createMany({
      data: items.map((item) => ({ itemId: item.id, warehouseId: outlet.id })),
    });
    const email = `e2e.${id}@example.com`;
    const user = await db.user.create({
      data: {
        name: `Admin E2E ${id}`,
        email,
        passwordHash: await hash("password123"),
        role: "outlet_admin",
      },
    });
    await db.employee.create({
      data: {
        name: user.name,
        warehouseId: outlet.id,
        position: "Barista",
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        userId: user.id,
      },
    });
    // Dibaca global-setup dari keluaran standar.
    console.log(JSON.stringify({ name: outlet.name, id: outlet.id, email }));
  } finally {
    await db.$disconnect();
  }
}

main(process.env.DATABASE_URL!).catch((error) => {
  console.error(error);
  process.exit(1);
});
