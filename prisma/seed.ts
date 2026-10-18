// Data awal untuk pengembangan dan pengujian. HANYA data contoh, bukan data produksi.
// Aman dijalankan berulang: semua baris dibuat dengan upsert pada kunci uniknya.
import "dotenv/config";

import { hash } from "@node-rs/argon2";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient, type Unit } from "../src/generated/prisma/client";
import { pgConfig } from "../src/server/db-config";

const db = new PrismaClient({
  adapter: new PrismaPg(pgConfig(process.env.DATABASE_URL)),
});

function env(name: string, fallback: string) {
  return process.env[name]?.trim() || fallback;
}

// Tanggal mulai berlaku harga contoh.
const PRICE_DATE = new Date("2026-10-01T00:00:00.000Z");

const items: { code: string; name: string; category: string; unit: Unit; price: string }[] = [
  { code: "BHN-001", name: "UHT", category: "Bahan", unit: "liter", price: "17000" },
  { code: "BHN-002", name: "Gula pasir", category: "Bahan", unit: "kg", price: "17000" },
  { code: "BHN-003", name: "Telur", category: "Bahan", unit: "pcs", price: "2000" },
  { code: "BHN-004", name: "Espresso", category: "Bahan", unit: "liter", price: "37000" },
  { code: "BHN-005", name: "Minyak goreng", category: "Bahan", unit: "liter", price: "19500" },
  { code: "BHN-006", name: "SKM", category: "Bahan", unit: "kg", price: "24000" },
  { code: "BHN-007", name: "Milo sachet", category: "Bahan", unit: "pcs", price: "3500" },
  // Perlu diverifikasi ke client: Rp2.200 per gram terlihat terlalu mahal.
  { code: "BHN-008", name: "Matcha powder", category: "Bahan", unit: "gram", price: "2200" },
  // Asumsi 1 slop = 50 pcs.
  { code: "KMS-001", name: "Cup 12", category: "Kemasan", unit: "pcs", price: "530" },
  { code: "KMS-002", name: "Tutup cup", category: "Kemasan", unit: "pcs", price: "200" },
];

// Stok minimum contoh per satuan.
const minStock: Record<Unit, string> = { liter: "3", kg: "2", gram: "200", pcs: "50", pack: "2" };

async function upsertUser(input: {
  name: string;
  email: string;
  password: string;
  role: "super_admin" | "outlet_admin";
}) {
  const email = input.email.toLowerCase();
  return db.user.upsert({
    where: { email },
    update: {},
    create: {
      name: input.name,
      email,
      passwordHash: await hash(input.password),
      role: input.role,
    },
  });
}

// Outlet per usaha. Lakuu punya dua outlet (FIB dan Soedarto), sesuai spreadsheet lama.
const outletList = [
  { name: "Tostii", business: "Tostii", admin: "admin.tostii@example.com" },
  { name: "Lakuu FIB", business: "Lakuu", admin: "admin.lakuu@example.com" },
  { name: "Lakuu Soedarto", business: "Lakuu", admin: "admin.soedarto@example.com" },
];

async function main() {
  const businesses = new Map<string, number>();
  for (const name of ["Tostii", "Lakuu"]) {
    const business = await db.business.upsert({ where: { name }, update: {}, create: { name } });
    businesses.set(name, business.id);
  }

  // Database lama punya gudang "Lakuu"; namanya diganti, isinya tetap.
  const oldLakuu = await db.warehouse.findUnique({ where: { name: "Lakuu" } });
  if (oldLakuu && !(await db.warehouse.findUnique({ where: { name: "Lakuu FIB" } }))) {
    await db.warehouse.update({ where: { id: oldLakuu.id }, data: { name: "Lakuu FIB" } });
  }

  const central = await db.warehouse.upsert({
    where: { name: "Pusat" },
    update: {},
    create: { name: "Pusat", type: "central" },
  });
  const outlets = [];
  for (const outlet of outletList) {
    outlets.push(
      await db.warehouse.upsert({
        where: { name: outlet.name },
        update: {},
        create: { name: outlet.name, type: "outlet", businessId: businesses.get(outlet.business)! },
      }),
    );
  }

  const categories = new Map<string, number>();
  for (const name of ["Bahan", "Kemasan", "Kebersihan", "Alat tulis"]) {
    const category = await db.category.upsert({ where: { name }, update: {}, create: { name } });
    categories.set(name, category.id);
  }

  for (const entry of items) {
    const item = await db.item.upsert({
      where: { code: entry.code },
      update: {},
      create: {
        code: entry.code,
        name: entry.name,
        categoryId: categories.get(entry.category)!,
        unit: entry.unit,
      },
    });
    await db.itemPrice.upsert({
      where: { itemId_effectiveFrom: { itemId: item.id, effectiveFrom: PRICE_DATE } },
      update: {},
      create: { itemId: item.id, pricePerUnit: entry.price, effectiveFrom: PRICE_DATE },
    });
    for (const warehouse of [central, ...outlets]) {
      await db.warehouseItem.upsert({
        where: { itemId_warehouseId: { itemId: item.id, warehouseId: warehouse.id } },
        update: {},
        create: { itemId: item.id, warehouseId: warehouse.id, minStock: minStock[entry.unit] },
      });
    }
  }

  // Dua Super Admin dari environment (Fasya dan Ninuk).
  for (const n of [1, 2]) {
    await upsertUser({
      name: env(`SEED_SUPER_ADMIN_${n}_NAME`, n === 1 ? "Fasya" : "Ninuk"),
      email: env(
        `SEED_SUPER_ADMIN_${n}_EMAIL`,
        n === 1 ? "fasya@example.com" : "ninuk@example.com",
      ),
      password: env(`SEED_SUPER_ADMIN_${n}_PASSWORD`, "password123"),
      role: "super_admin",
    });
  }

  // Satu karyawan contoh per outlet, masing-masing dengan akun admin outlet.
  for (const [index, outlet] of outletList.entries()) {
    const user = await upsertUser({
      name: `Admin ${outlet.name}`,
      email: outlet.admin,
      password: env("SEED_OUTLET_ADMIN_PASSWORD", "password123"),
      role: "outlet_admin",
    });
    await db.employee.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        name: user.name,
        warehouseId: outlets[index].id,
        position: "Barista",
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        userId: user.id,
      },
    });
  }

  console.log(
    "Seed selesai: 2 usaha, 4 gudang, 4 kategori, 10 barang, 2 Super Admin, 3 admin outlet.",
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
