// DAFTAR CONTOH sampai data gudang diambil dari database.
export type WarehouseSlug = "central" | "tostii" | "lakuu";

export type Warehouse = {
  slug: WarehouseSlug;
  name: string;
};

export const warehouses: Warehouse[] = [
  { slug: "central", name: "Pusat" },
  { slug: "tostii", name: "Tostii" },
  { slug: "lakuu", name: "Lakuu" },
];

// Outlet saja: untuk hitung fisik harian dan laporan keuangan (Pusat tidak punya keduanya).
export const outletWarehouses = warehouses.filter(
  (warehouse) => warehouse.slug !== "central",
);
