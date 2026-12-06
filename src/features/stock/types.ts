export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

// Satu baris di daftar stok: satu barang di satu gudang.
export type StockRow = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  baseUnit: string;
  quantity: number;
  minStock: number;
  status: StockStatus;
  // Nilai rupiah (jumlah × harga master). Selalu null untuk admin outlet.
  value: number | null;
};

// Satu barang di form hitung fisik.
export type CountItem = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  // Label satuan untuk tampilan ("kg", "pcs").
  baseUnit: string;
  // Barang bersatuan pcs hanya menerima bilangan bulat.
  wholeOnly: boolean;
  // "Seharusnya ada" menurut catatan sistem.
  expected: number;
  // Sisa fisik yang sudah dikirim (halaman terkunci); null bila tidak diisi.
  submitted: number | null;
  // Rata-rata pemakaian harian 7 hari terakhir (hanya Cek Stok harian); null bila belum cukup data.
  typicalUsage?: number | null;
};
