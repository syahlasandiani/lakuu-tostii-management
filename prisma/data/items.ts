import type { Unit } from "../../src/generated/prisma/client";

// Daftar barang master untuk seed bawaan sistem manajemen stok 3 gudang (Central, Tostii, Lakuu).
// - Lakuu: Berdasarkan data rekap bahan baku aktif.
// - Tostii & Central: Berdasarkan form opname stok fisik.

export const CENTRAL = "Pusat";
export const TOSTII_OUTLET = "Tostii";
export const LAKUU_OUTLET = "Lakuu";

const LAKUU = [CENTRAL, LAKUU_OUTLET];
const TOSTII = [CENTRAL, TOSTII_OUTLET];
const BOTH = [CENTRAL, TOSTII_OUTLET, LAKUU_OUTLET];
const CENTRAL_ONLY = [CENTRAL];

export type SeedItem = {
  code: string;
  name: string;
  category: string;
  unit: Unit;
  warehouses: string[];
};

// Delapan kategori dari hasil riset gudang FNB (keputusan 3 Desember 2026), urut dari bahan makanan
// yang paling cepat rusak sampai perlengkapan.
export const ITEM_CATEGORIES = [
  "Bahan Baku Segar",
  "Bahan Kering",
  "Bumbu dan Penyedap",
  "Bahan Olahan",
  "Bahan Minuman",
  "Kemasan",
  "Barang Habis Pakai",
  "Perlengkapan",
];

// ==========================================
// 1. KELOMPOK BARANG LAKUU & SHARED ITEMS
// ==========================================
// prettier-ignore
export const lakuuItems: SeedItem[] = [
  // Bahan
  { code: "BHN-101", name: "Espresso", category: "Bahan Baku Segar", unit: "liter", warehouses: LAKUU },
  { code: "BHN-102", name: "Susu UHT", category: "Bahan Olahan", unit: "liter", warehouses: BOTH },
  { code: "BHN-103", name: "Susu Kental Manis (SKM) 2.5 Kg", category: "Bahan Olahan", unit: "pcs", warehouses: BOTH },
  { code: "BHN-104", name: "Susu Kental Manis (SKM) 1 Kg", category: "Bahan Olahan", unit: "pcs", warehouses: BOTH },
  { code: "BHN-105", name: "Gula Aren Masterista 1 Kg", category: "Bahan Kering", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-106", name: "Gula Aren Cair 1 Liter", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-107", name: "Gula Aren Cair 1.3 Liter", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-108", name: "Creamer Bubuk 500 Gram", category: "Bahan Minuman", unit: "pack", warehouses: LAKUU },
  { code: "BHN-109", name: "Sirup Tofico Hazelnut", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-110", name: "Sirup Tofico Salted Caramel", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-111", name: "Sirup Tofico Vanilla", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-112", name: "Sirup Tofico Pistachio", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-113", name: "Sirup Tofico Butterscotch", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-114", name: "Sirup Peppermint", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-116", name: "Choco Powder (Porsi)", category: "Bahan Minuman", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-117", name: "Bubuk Milo Sachet", category: "Bahan Minuman", unit: "pcs", warehouses: BOTH },
  { code: "BHN-120", name: "Hydrococo", category: "Bahan Minuman", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-121", name: "Es Krim (Ice Cream)", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-122", name: "Gula Pasir", category: "Bahan Kering", unit: "kg", warehouses: BOTH },
  { code: "BHN-131", name: "Roti Toast", category: "Bahan Baku Segar", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-132", name: "Donat", category: "Bahan Baku Segar", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-133", name: "Margarin Blueband 500 Gram", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-134", name: "Selai Coklat Goldenfil", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-135", name: "Selai Strawberry Goldenfil", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-136", name: "Selai Greentea Goldenfil", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-137", name: "Selai Tiramisu 250 Gram", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-138", name: "Vanilla Glaze 500 Gram", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-139", name: "Keju Balok (Porsi)", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-140", name: "Keju Slice", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-141", name: "Crispy Ball 250 Gram", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-142", name: "Sprinkle Pasir 250 Gram", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-143", name: "Cornflakes 250 Gram", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-144", name: "Selai Caramel Morin 2 Kg", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-145", name: "Coklat Tabur (Choco Tabur)", category: "Bahan Olahan", unit: "pack", warehouses: LAKUU },
  { code: "BHN-146", name: "Telur Ayam", category: "Bahan Baku Segar", unit: "pcs", warehouses: BOTH },
  { code: "BHN-147", name: "Beef Patty", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-148", name: "Chicken Patty", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-149", name: "Sosis", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-150", name: "Kentang Goreng (Porsi 100 Gram)", category: "Bahan Olahan", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-151", name: "Saus Barbeque (BBQ) 1 Kg", category: "Bumbu dan Penyedap", unit: "pack", warehouses: LAKUU },
  { code: "BHN-152", name: "Saus Sambal 1 Kg", category: "Bumbu dan Penyedap", unit: "pack", warehouses: LAKUU },
  { code: "BHN-153", name: "Saus Sambal 380 Gram", category: "Bumbu dan Penyedap", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-154", name: "Saus Sambal Sachet", category: "Bumbu dan Penyedap", unit: "pack", warehouses: LAKUU },
  { code: "BHN-155", name: "Mayonaise", category: "Bumbu dan Penyedap", unit: "pack", warehouses: LAKUU },
  { code: "BHN-156", name: "Minyak Goreng", category: "Bumbu dan Penyedap", unit: "liter", warehouses: BOTH },
  { code: "BHN-157", name: "Oregano Kering", category: "Bumbu dan Penyedap", unit: "pack", warehouses: LAKUU },
  { code: "BHN-158", name: "Snack Mie", category: "Bahan Kering", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-159", name: "Snack Makaroni", category: "Bahan Kering", unit: "pcs", warehouses: LAKUU },
  { code: "BHN-160", name: "Snack Basreng", category: "Bahan Kering", unit: "pcs", warehouses: LAKUU },

  // Kemasan
  { code: "KMS-101", name: "Cup Minuman 12 Oz (Slop)", category: "Kemasan", unit: "pack", warehouses: LAKUU },
  { code: "KMS-102", name: "Tutup Cup Minuman (Slop)", category: "Kemasan", unit: "pack", warehouses: LAKUU },
  { code: "KMS-103", name: "Box Toast Ukuran Kecil (S)", category: "Kemasan", unit: "pcs", warehouses: LAKUU },
  { code: "KMS-104", name: "Box Toast Ukuran Sedang (M)", category: "Kemasan", unit: "pcs", warehouses: LAKUU },
  { code: "KMS-105", name: "Mika Toast", category: "Kemasan", unit: "pcs", warehouses: LAKUU },
  { code: "KMS-106", name: "Kertas Alas Roti (Wrapping Paper)", category: "Kemasan", unit: "pack", warehouses: LAKUU },
  { code: "KMS-107", name: "Sedotan", category: "Kemasan", unit: "pack", warehouses: BOTH },
  { code: "KMS-108", name: "Plastik Takeaway 1 Cup", category: "Kemasan", unit: "pack", warehouses: BOTH },
  { code: "KMS-109", name: "Plastik Takeaway 2 Cup", category: "Kemasan", unit: "pack", warehouses: BOTH },
  { code: "KMS-110", name: "Plastik PE Ukuran 20", category: "Kemasan", unit: "pack", warehouses: LAKUU },
  { code: "KMS-111", name: "Plastik PE Ukuran 25", category: "Kemasan", unit: "pack", warehouses: LAKUU },
  { code: "KMS-112", name: "Garpu Plastik Hitam", category: "Kemasan", unit: "pack", warehouses: LAKUU },
  { code: "KMS-113", name: "Garpu Kayu (Isi 100)", category: "Kemasan", unit: "pack", warehouses: LAKUU },

  // Kebersihan
  { code: "KBR-101", name: "Plastik Sampah (Trash Bag)", category: "Barang Habis Pakai", unit: "pack", warehouses: LAKUU },
  { code: "KBR-102", name: "Tisu", category: "Barang Habis Pakai", unit: "pack", warehouses: BOTH },
  { code: "KBR-103", name: "Sabun Cuci Piring (Sunlight)", category: "Barang Habis Pakai", unit: "pack", warehouses: BOTH },
  { code: "KBR-104", name: "Pembersih Lantai (SOS Lantai)", category: "Barang Habis Pakai", unit: "pcs", warehouses: LAKUU },
  { code: "KBR-105", name: "Pembersih Kaca (Cling)", category: "Barang Habis Pakai", unit: "pack", warehouses: BOTH },
  { code: "KBR-106", name: "Sarung Tangan Plastik (Handglove)", category: "Barang Habis Pakai", unit: "pack", warehouses: BOTH },
  { code: "KBR-107", name: "Spons Cuci Piring", category: "Barang Habis Pakai", unit: "pcs", warehouses: LAKUU },

  // Alat Tulis
  { code: "ATK-101", name: "Kertas Struk Kasir (Thermal Paper)", category: "Perlengkapan", unit: "pcs", warehouses: LAKUU },
  { code: "ATK-102", name: "Spidol", category: "Perlengkapan", unit: "pcs", warehouses: BOTH },
  { code: "ATK-103", name: "Pulpen (Ballpoint)", category: "Perlengkapan", unit: "pcs", warehouses: BOTH },
  { code: "ATK-104", name: "Isolasi / Lakban", category: "Perlengkapan", unit: "pcs", warehouses: LAKUU },
  { code: "ATK-105", name: "Buku Catatan Omzet", category: "Perlengkapan", unit: "pcs", warehouses: LAKUU },
  { code: "ATK-106", name: "Buku Catatan Stok", category: "Perlengkapan", unit: "pcs", warehouses: LAKUU },

  // Operasional Harian
  { code: "OPS-101", name: "Baterai Timbangan", category: "Perlengkapan", unit: "pcs", warehouses: BOTH },
  { code: "OPS-102", name: "Gas LPG (Tabung)", category: "Perlengkapan", unit: "pcs", warehouses: BOTH },
  { code: "OPS-103", name: "Air Galon", category: "Bahan Minuman", unit: "pcs", warehouses: BOTH },
  { code: "OPS-104", name: "Es Batu", category: "Bahan Minuman", unit: "pcs", warehouses: BOTH },
];

// ==========================================
// 2. KELOMPOK BARANG KHUSUS TOSTII
// ==========================================
// prettier-ignore
export const tostiiItems: SeedItem[] = [
  // Bahan Tostii
  { code: "BHN-201", name: "Bubuk Teh", category: "Bahan Kering", unit: "gram", warehouses: TOSTII },
  { code: "BHN-202", name: "Bubuk Kopi", category: "Bahan Kering", unit: "gram", warehouses: TOSTII },
  { code: "BHN-203", name: "Biang Teh", category: "Bahan Baku Segar", unit: "ml", warehouses: TOSTII },
  { code: "BHN-204", name: "Biang Kopi", category: "Bahan Baku Segar", unit: "ml", warehouses: TOSTII },
  // Matcha Lakuu dan Tostii satu barang yang sama, per gram (keputusan client 6 Desember 2026).
  // Menggantikan BHN-115 "Matcha Powder (Porsi)" Lakuu.
  { code: "BHN-205", name: "Bubuk Matcha", category: "Bahan Minuman", unit: "gram", warehouses: BOTH },
  { code: "BHN-206", name: "Matcha Ice Cream", category: "Bahan Minuman", unit: "gram", warehouses: TOSTII },
  // Menggantikan BHN-119 "Matcha Strawberry 500 Gram" Lakuu (1 pack = 500 gram).
  { code: "BHN-207", name: "Matcha Strawberry", category: "Bahan Minuman", unit: "gram", warehouses: BOTH },
  { code: "BHN-208", name: "Susu Evaporasi", category: "Bahan Olahan", unit: "pack", warehouses: TOSTII },
  { code: "BHN-209", name: "Premix Waffle", category: "Bahan Kering", unit: "pack", warehouses: TOSTII },
  { code: "BHN-210", name: "Adonan Waffle (Porsi)", category: "Bahan Baku Segar", unit: "pcs", warehouses: TOSTII },
  { code: "BHN-211", name: "Crumble Coklat", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-212", name: "Crumble Matcha", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-213", name: "Crumble Strawberry", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-214", name: "Pocky Coklat", category: "Bahan Olahan", unit: "pack", warehouses: TOSTII },
  { code: "BHN-215", name: "Pocky Strawberry", category: "Bahan Olahan", unit: "pack", warehouses: TOSTII },
  { code: "BHN-216", name: "Perisa / Pewarna Susu", category: "Bumbu dan Penyedap", unit: "ml", warehouses: TOSTII },
  { code: "BHN-217", name: "Perisa / Pewarna Coklat", category: "Bumbu dan Penyedap", unit: "ml", warehouses: TOSTII },
  { code: "BHN-218", name: "Perisa / Pewarna Strawberry", category: "Bumbu dan Penyedap", unit: "ml", warehouses: TOSTII },
  { code: "BHN-219", name: "Perisa / Pewarna Matcha", category: "Bumbu dan Penyedap", unit: "ml", warehouses: TOSTII },
  { code: "BHN-220", name: "Selai Vanila", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-221", name: "Selai Strawberry", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-222", name: "Keju Balok Kecil (Potong)", category: "Bahan Olahan", unit: "pcs", warehouses: TOSTII },
  { code: "BHN-223", name: "Selai Matcha", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-224", name: "Susu Kental Manis (SKM) Coklat", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-225", name: "Selai Goldenfil Keju", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-226", name: "Selai Goldenfil Choco Crunchy", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-227", name: "Selai Caramel", category: "Bahan Olahan", unit: "gram", warehouses: TOSTII },
  { code: "BHN-228", name: "Pastry (Potong)", category: "Bahan Baku Segar", unit: "pcs", warehouses: TOSTII },
  { code: "BHN-229", name: "Buah Strawberry", category: "Bahan Baku Segar", unit: "pcs", warehouses: TOSTII },
  { code: "BHN-230", name: "Bubuk Es Krim", category: "Bahan Kering", unit: "pack", warehouses: TOSTII },
  { code: "BHN-231", name: "Es Krim Jadi", category: "Bahan Baku Segar", unit: "gram", warehouses: TOSTII },
  { code: "BHN-232", name: "Whip Cream Cair (Botol)", category: "Bahan Olahan", unit: "pack", warehouses: TOSTII },
  { code: "BHN-233", name: "Whip Cream Jadi", category: "Bahan Baku Segar", unit: "pack", warehouses: TOSTII },

  // Kemasan Tostii
  { code: "KMS-201", name: "Plastik Segitiga (Piping Bag Whip)", category: "Kemasan", unit: "pack", warehouses: TOSTII },
  { code: "KMS-202", name: "Cup Waffle", category: "Kemasan", unit: "pack", warehouses: TOSTII },
  { code: "KMS-203", name: "Cup Minuman Tostii", category: "Kemasan", unit: "pack", warehouses: TOSTII },
  { code: "KMS-204", name: "Tutup Cup Minuman Tostii", category: "Kemasan", unit: "pack", warehouses: TOSTII },
  { code: "KMS-205", name: "Sendok Es Krim", category: "Kemasan", unit: "pack", warehouses: TOSTII },
  { code: "KMS-206", name: "Kertas Bungkus / Panggang", category: "Kemasan", unit: "pack", warehouses: TOSTII },

  // Kebersihan & Alat Tulis Tostii
  { code: "KBR-201", name: "Pembersih Lantai (Wipol)", category: "Barang Habis Pakai", unit: "pack", warehouses: TOSTII },
  { code: "ATK-201", name: "Tipe-X (Correction Pen)", category: "Perlengkapan", unit: "pcs", warehouses: TOSTII },
];

// ==========================================
// 3. KELOMPOK BARANG KHUSUS PUSAT (CENTRAL)
// ==========================================
// prettier-ignore
export const centralItems: SeedItem[] = [
  { code: "BHN-241", name: "Sirup Success Strawberry", category: "Bahan Olahan", unit: "ml", warehouses: CENTRAL_ONLY },
  { code: "BHN-242", name: "Tepung Terigu", category: "Bahan Kering", unit: "gram", warehouses: CENTRAL_ONLY },
  { code: "BHN-243", name: "Tepung Tapioka", category: "Bahan Kering", unit: "pack", warehouses: CENTRAL_ONLY },
  { code: "BHN-244", name: "Tepung Custard", category: "Bahan Kering", unit: "kg", warehouses: CENTRAL_ONLY },
  { code: "BHN-245", name: "Baking Powder", category: "Bahan Kering", unit: "kg", warehouses: CENTRAL_ONLY },
  { code: "ATK-202", name: "Isi Staples", category: "Perlengkapan", unit: "pack", warehouses: CENTRAL_ONLY },
];

export const realItems: SeedItem[] = [...lakuuItems, ...tostiiItems, ...centralItems];
