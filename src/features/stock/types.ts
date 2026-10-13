export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

// Satu baris di daftar stok: satu barang di satu gudang.
export type StockRow = {
  code: string;
  name: string;
  category: string;
  baseUnit: string;
  quantity: number;
  minStock: number;
  // Harga master per satuan dasar.
  price: number;
  status: StockStatus;
  value: number;
};

export type Packaging = {
  name: string;
  // Isi kemasan dalam satuan dasar.
  baseQuantity: number;
};

// Satu barang di form hitung fisik.
export type CountItem = {
  code: string;
  name: string;
  category: string;
  baseUnit: string;
  // "Seharusnya ada" menurut catatan sistem.
  expected: number;
  packagings: Packaging[];
};
