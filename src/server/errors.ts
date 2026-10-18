// Galat bisnis: pesan ditampilkan apa adanya kepada pengguna.
export const errorMessages = {
  UNAUTHORIZED: "Anda tidak punya akses untuk tindakan ini.",
  ACCOUNT_INACTIVE: "Akun ini tidak aktif.",
  INVALID_CREDENTIALS: "Email atau kata sandi salah.",
  MONTH_CLOSED: "Bulan ini sudah ditutup. Hubungi Super Admin untuk mengubah data.",
  PRICE_MONTH_CLOSED: "Tanggal berlaku harga tidak boleh di bulan yang sudah ditutup.",
  PRICE_DATE_TAKEN: "Barang ini sudah punya harga yang berlaku mulai tanggal itu.",
  FUTURE_DATE: "Tanggal tidak boleh lebih dari hari ini.",
  INVALID_QUANTITY: "Jumlah harus berupa angka lebih dari 0.",
  ITEM_NOT_REGISTERED: "Barang belum terdaftar di gudang ini. Daftarkan dulu di Master data.",
  ITEM_INACTIVE: "Barang sudah tidak aktif.",
  UNIT_LOCKED:
    "Satuan tidak bisa diubah karena barang ini sudah punya riwayat stok. Nonaktifkan lalu buat barang baru.",
  CODE_TAKEN: "Kode barang sudah dipakai barang lain.",
  EMAIL_TAKEN: "Email sudah dipakai akun lain.",
  NAME_TAKEN: "Nama sudah dipakai.",
  NOT_FOUND: "Data tidak ditemukan.",
  RECEIPT_REQUIRED: "Tambahkan minimal satu foto nota.",
  ITEMS_REQUIRED: "Tambahkan minimal satu barang.",
  PURCHASE_LOCKED: "Pembelian ini sudah direimburse. Batalkan pembayaran dulu untuk mengubahnya.",
  INVALID_PAYER: "Penalang harus Fasya atau Ninuk (akun Super Admin).",
  CENTRAL_STOCK_SHORT: "Stok Pusat tidak cukup.",
  NOT_OUTLET: "Pengiriman hanya ke gudang outlet.",
  EMPLOYEE_NOT_OUTLET: "Karyawan hanya bisa ditempatkan di outlet, bukan di Pusat.",
  SHIPMENT_CANCELLED: "Pengiriman ini sudah dibatalkan.",
  FILE_INVALID: "Foto nota harus berupa gambar JPG, PNG, atau WEBP, atau file PDF, maksimal 5 MB.",
  INVALID_INPUT: "Isian belum benar. Periksa kembali.",
} as const;

export type ErrorCode = keyof typeof errorMessages;

export class BusinessError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string = errorMessages[code],
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "BusinessError";
  }
}

// Bentuk balikan setiap Server Action. Galat bisnis tidak dilempar ke klien.
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message: string; fieldErrors?: Record<string, string> };

export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof BusinessError) {
      return { ok: false, code: error.code, message: error.message };
    }
    throw error;
  }
}
