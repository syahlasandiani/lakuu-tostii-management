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
  INVALID_PAYER: "Dibayar oleh harus akun Super Admin yang aktif.",
  CENTRAL_STOCK_SHORT: "Stok Pusat tidak cukup.",
  NOT_OUTLET: "Pengiriman hanya ke gudang outlet.",
  EMPLOYEE_NOT_OUTLET: "Karyawan hanya bisa ditempatkan di outlet, bukan di Pusat.",
  SHIPMENT_CANCELLED: "Pengiriman ini sudah dibatalkan.",
  FILE_INVALID: "Foto nota harus berupa gambar JPG, PNG, atau WEBP, maksimal 5 MB.",
  QUANTITY_MUST_BE_WHOLE: "Jumlah barang bersatuan pcs harus bilangan bulat.",
  COUNT_LOCKED: "Laporan stok tanggal ini sudah dikirim. Hubungi Super Admin untuk mengoreksi.",
  COUNT_DATE_NOT_ALLOWED:
    "Laporan hanya bisa dikirim untuk hari ini atau kemarin. Hubungi Super Admin.",
  CONFIRM_NO_CHANGE: "Anda belum mengubah stok apa pun hari ini. Yakin tidak ada perubahan?",
  CONFIRM_SURPLUS:
    "Ada sisa di gudang yang lebih banyak dari catatan. Periksa lagi sebelum mengirim.",
  HOLIDAY_REJECTED: "Tanggal ini sudah ada data terisi, jadi tidak bisa ditandai libur.",
  OPENING_INCOMPLETE: "Isi sisa semua barang sebelum menyimpan stok awal.",
  WAREHOUSE_HAS_HISTORY:
    "Gudang ini sudah punya riwayat stok, jadi stok awal tidak bisa diatur lagi.",
  REVENUE_LOCKED:
    "Laporan pemasukan tanggal ini sudah dikirim. Hubungi Super Admin untuk mengoreksi.",
  DAY_IS_HOLIDAY: "Tanggal ini ditandai libur, jadi tidak ada isian yang perlu dikirim.",
  CONFIRM_CANCEL_HOLIDAY: "Tanggal ini ditandai libur. Simpan tetap dan batalkan status libur?",
  CONFIRM_ZERO_REVENUE: "Total pemasukan hari ini Rp0. Yakin?",
  REASON_REQUIRED: "Tulis alasan koreksi.",
  INVALID_AMOUNT: "Nominal harus berupa angka rupiah bulat, 0 atau lebih.",
  ATTENDANCE_LOCKED:
    "Absensi tanggal ini sudah dikirim dan terkunci. Hubungi Super Admin bila perlu koreksi.",
  INVALID_HOURS: "Jam pulang harus setelah jam masuk, di hari yang sama.",
  OUTLET_LOCATION_NOT_SET: "Lokasi outlet belum diatur Super Admin, jadi absen belum bisa dipakai.",
  OUTSIDE_GEOFENCE: "Anda berada di luar area outlet, jadi belum bisa absen.",
  LOCATION_INACCURATE: "Lokasi HP kurang akurat. Coba lagi.",
  ALREADY_CLOCKED_IN: "Anda sudah absen masuk hari ini. Tekan Absen pulang saat selesai kerja.",
  NOT_CLOCKED_IN: "Anda belum absen masuk hari ini.",
  NOT_EMPLOYEE: "Akun ini tidak terhubung ke data karyawan.",
  PAY_RATE_DATE_TAKEN: "Sudah ada tarif yang berlaku mulai tanggal itu.",
  EXPENSE_DESCRIPTION_REQUIRED: "Tulis keterangan untuk biaya lain-lain.",
  NOTHING_TO_REIMBURSE: "Pilih minimal satu pembelian yang belum dibayar.",
  REIMBURSEMENT_CANCELLED: "Pembayaran ini sudah dibatalkan.",
  MONTH_NOT_ENDED: "Bulan ini baru bisa diakhiri mulai hari terakhirnya.",
  MONTH_ORDER: "Akhiri bulan sebelumnya dulu.",
  MONTH_CONFIRM_MISMATCH: "Ketik nama bulan persis seperti yang diminta untuk mengakhiri bulan.",
  IMPORT_INVALID: "Berkas impor belum benar. Periksa baris yang ditandai.",
  TOO_MANY_ATTEMPTS: "Terlalu banyak percobaan masuk yang gagal. Coba lagi 15 menit lagi.",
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
  | {
      ok: false;
      code: ErrorCode;
      message: string;
      fieldErrors?: Record<string, string>;
      details?: Record<string, unknown>;
    };

export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof BusinessError) {
      return { ok: false, code: error.code, message: error.message, details: error.details };
    }
    throw error;
  }
}
