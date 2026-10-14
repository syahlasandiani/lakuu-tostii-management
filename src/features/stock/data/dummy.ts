// DATA CONTOH untuk tahap desain tampilan. Diganti data dari database saat fitur disambungkan.
// Nama barang diambil dari form stok; angka stok, minimum, dan harga adalah karangan.
import { getStockStatus } from "@/features/stock/lib/stock-status";
import type { WarehouseSlug } from "@/config/warehouses";
import type { CountItem, Packaging, StockRow } from "@/features/stock/types";

type DummyItem = {
  code: string;
  name: string;
  category: string;
  baseUnit: string;
  price: number;
  // [stok, stok minimum] per gudang; gudang yang tidak mengelola barang ini dikosongkan.
  stock: Partial<Record<WarehouseSlug, [number, number]>>;
};

const items: DummyItem[] = [
  {
    code: "BRG-001",
    name: "Bubuk Teh",
    category: "Bahan",
    baseUnit: "gr",
    price: 60,
    stock: { central: [2500, 1000], tostii: [300, 200], lakuu: [450, 200] },
  },
  {
    code: "BRG-002",
    name: "Bubuk Kopi",
    category: "Bahan",
    baseUnit: "gr",
    price: 120,
    stock: { central: [1800, 1000], tostii: [30, 150], lakuu: [220, 150] },
  },
  {
    code: "BRG-003",
    name: "Matcha",
    category: "Bahan",
    baseUnit: "gr",
    price: 450,
    stock: { central: [900, 500], tostii: [200, 100] },
  },
  {
    code: "BRG-004",
    name: "Susu UHT",
    category: "Bahan",
    baseUnit: "liter",
    price: 18500,
    stock: { central: [24, 12], tostii: [0, 3], lakuu: [5, 3] },
  },
  {
    code: "BRG-005",
    name: "SKM",
    category: "Bahan",
    baseUnit: "kg",
    price: 23000,
    stock: { central: [11, 5], tostii: [0, 1], lakuu: [2.5, 1] },
  },
  {
    code: "BRG-006",
    name: "Telur",
    category: "Bahan",
    baseUnit: "pcs",
    price: 2000,
    stock: { central: [158, 60], tostii: [16, 10], lakuu: [42, 20] },
  },
  {
    code: "BRG-007",
    name: "Gula",
    category: "Bahan",
    baseUnit: "kg",
    price: 17000,
    stock: { central: [7, 10], tostii: [1, 1], lakuu: [3.5, 2] },
  },
  {
    code: "BRG-008",
    name: "Minyak Goreng",
    category: "Bahan",
    baseUnit: "liter",
    price: 19000,
    stock: { central: [2, 4], tostii: [1, 1], lakuu: [1.5, 2] },
  },
  {
    code: "BRG-009",
    name: "Premix Waffle",
    category: "Bahan",
    baseUnit: "pack",
    price: 32000,
    stock: { central: [8, 4], tostii: [0, 1] },
  },
  {
    code: "BRG-010",
    name: "Choco Powder",
    category: "Bahan",
    baseUnit: "gr",
    price: 180,
    stock: { central: [700, 500], lakuu: [120, 200] },
  },
  {
    code: "BRG-011",
    name: "Toast",
    category: "Bahan",
    baseUnit: "pack",
    price: 14000,
    stock: { central: [0, 6], lakuu: [4, 4] },
  },
  {
    code: "BRG-012",
    name: "Beef Patty",
    category: "Bahan",
    baseUnit: "pack",
    price: 48000,
    stock: { central: [6, 3], lakuu: [2, 2] },
  },
  {
    code: "BRG-013",
    name: "Cup",
    category: "Kemasan",
    baseUnit: "pcs",
    price: 450,
    stock: { central: [1500, 500], tostii: [125, 200], lakuu: [340, 200] },
  },
  {
    code: "BRG-014",
    name: "Tutup Cup",
    category: "Kemasan",
    baseUnit: "pcs",
    price: 200,
    stock: { central: [1750, 500], tostii: [130, 200], lakuu: [360, 200] },
  },
  {
    code: "BRG-015",
    name: "Sedotan",
    category: "Kemasan",
    baseUnit: "pack",
    price: 9000,
    stock: { central: [12, 4], tostii: [0.5, 1], lakuu: [2, 1] },
  },
  {
    code: "BRG-016",
    name: "Plastik 1 Cup",
    category: "Kemasan",
    baseUnit: "pack",
    price: 7500,
    stock: { central: [8, 4], tostii: [0, 1], lakuu: [3, 1] },
  },
  {
    code: "BRG-017",
    name: "Tisu",
    category: "Kebersihan",
    baseUnit: "pack",
    price: 11000,
    stock: { central: [5, 4], tostii: [0, 1], lakuu: [1, 1] },
  },
  {
    code: "BRG-018",
    name: "Sunlight",
    category: "Kebersihan",
    baseUnit: "pack",
    price: 16000,
    stock: { central: [2, 2], tostii: [1, 1], lakuu: [1, 1] },
  },
  {
    code: "BRG-019",
    name: "Es Batu",
    category: "Operasional",
    baseUnit: "pack",
    price: 1800,
    stock: { tostii: [0, 1], lakuu: [2, 1] },
  },
  {
    code: "BRG-020",
    name: "Galon",
    category: "Operasional",
    baseUnit: "pcs",
    price: 6000,
    stock: { tostii: [2, 1], lakuu: [1, 1] },
  },
];

// Kemasan contoh per kode barang; isi dinyatakan dalam satuan dasar.
const packagings: Record<string, Packaging[]> = {
  "BRG-004": [
    { name: "ml", baseQuantity: 0.001 },
    { name: "karton (12 liter)", baseQuantity: 12 },
  ],
  "BRG-005": [
    { name: "pack kecil (1 kg)", baseQuantity: 1 },
    { name: "pack besar (2,5 kg)", baseQuantity: 2.5 },
  ],
  "BRG-006": [{ name: "kret (30 pcs)", baseQuantity: 30 }],
  "BRG-007": [{ name: "gram", baseQuantity: 0.001 }],
  "BRG-008": [{ name: "ml", baseQuantity: 0.001 }],
  "BRG-013": [{ name: "slop (50 pcs)", baseQuantity: 50 }],
  "BRG-014": [{ name: "slop (50 pcs)", baseQuantity: 50 }],
};

export function getDummyCountItems(warehouse: WarehouseSlug): CountItem[] {
  return getDummyStock(warehouse).map((row) => ({
    code: row.code,
    name: row.name,
    category: row.category,
    baseUnit: row.baseUnit,
    expected: row.quantity,
    packagings: packagings[row.code] ?? [],
  }));
}

export function getDummyStock(warehouse: WarehouseSlug): StockRow[] {
  return items.flatMap((item) => {
    const entry = item.stock[warehouse];
    if (!entry) return [];
    const [quantity, minStock] = entry;
    return [
      {
        code: item.code,
        name: item.name,
        category: item.category,
        baseUnit: item.baseUnit,
        price: item.price,
        quantity,
        minStock,
        status: getStockStatus(quantity, minStock),
        value: quantity * item.price,
      },
    ];
  });
}
