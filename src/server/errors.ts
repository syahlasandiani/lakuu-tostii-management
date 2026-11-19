// Galat bisnis: pesan ditampilkan apa adanya kepada pengguna.
export const errorMessages = {
  UNAUTHORIZED: "Anda tidak punya akses untuk tindakan ini.",
  ACCOUNT_INACTIVE: "Akun ini tidak aktif.",
  INVALID_CREDENTIALS: "Email atau kata sandi salah.",
  MONTH_CLOSED: "Bulan ini sudah ditutup. Hubungi Super Admin untuk mengubah data.",
  PRICE_MONTH_CLOSED: "Tanggal berlaku harga tidak boleh di bulan yang sudah ditutup.",
  PRICE_DATE_TAKEN: "Sudah ada harga yang berlaku mulai tanggal itu. Pilih tanggal lain.",
  FUTURE_DATE: "Tanggal tidak boleh lebih dari hari ini.",
  INVALID_QUANTITY: "Jumlah harus berupa angka lebih dari 0.",
  ITEM_NOT_REGISTERED:
    "Barang belum terdaftar di gudang ini. Daftarkan dulu di rincian barang (menu Barang).",
  ITEM_INACTIVE: "Barang ini sudah tidak aktif.",
  UNIT_LOCKED:
    "Satuan tidak bisa diubah karena barang ini sudah punya riwayat stok. Nonaktifkan lalu buat barang baru.",
  CODE_TAKEN: "Kode barang sudah dipakai barang lain.",
  EMAIL_TAKEN: "Email sudah dipakai akun lain.",
  NAME_TAKEN: "Nama ini sudah ada.",
  NOT_FOUND: "Data tidak ditemukan.",
  RECEIPT_REQUIRED: "Tambahkan minimal satu foto nota.",
  ITEMS_REQUIRED: "Tambahkan minimal satu barang.",
  PURCHASE_LOCKED: "Pembelian ini sudah direimburse. Batalkan pembayaran dulu untuk mengubahnya.",
  INVALID_PAYER: "Dibayar oleh harus akun Super Admin yang aktif.",
  CENTRAL_STOCK_SHORT: "Stok Pusat tidak cukup.",
  NOT_OUTLET: "Gudang tujuan harus gudang outlet.",
  SHIPMENT_RECEIVED:
    "Kiriman ini sudah diterima outlet, jadi tidak bisa diubah atau dibatalkan. Untuk barang yang kurang, putuskan selisihnya di rincian kiriman.",
  SHIPMENT_FROM_PURCHASE:
    "Kiriman ini dibuat dari pembelian langsung ke outlet. Ubah atau batalkan lewat pembeliannya.",
  PURCHASE_ITEMS_RECEIVED:
    "Barang pembelian ini sudah diterima outlet, jadi barang dan jumlahnya tidak bisa diubah.",
  SHIPMENT_ALREADY_RECEIVED: "Kiriman ini sudah diterima sebelumnya.",
  SHIPMENT_PENDING:
    "Ada kiriman yang belum diterima. Periksa dan tekan Diterima dulu di menu Kiriman sebelum mengirim rekap stok.",
  SHORTFALL_NOTE_REQUIRED: "Ada barang yang diterima kurang. Tulis alasannya.",
  SHORTFALL_RESOLVED: "Selisih barang ini sudah diputuskan.",
  MONTH_HAS_OPEN_SHIPMENTS:
    "Masih ada kiriman yang belum diterima outlet atau selisih kiriman yang belum diputuskan di bulan ini.",
  EMPLOYEE_NOT_OUTLET: "Karyawan hanya bisa ditempatkan di outlet, bukan di Pusat.",
  FILE_INVALID: "Foto nota harus berupa gambar JPG, PNG, atau WEBP, maksimal 5 MB.",
  QUANTITY_MUST_BE_WHOLE: "Jumlah barang ini harus bilangan bulat karena satuannya pcs.",
  COUNT_LOCKED: "Laporan stok tanggal ini sudah dikirim. Hubungi Super Admin untuk mengoreksi.",
  COUNT_DATE_NOT_ALLOWED:
    "Laporan hanya bisa dikirim untuk hari ini atau kemarin. Hubungi Super Admin.",
  CONFIRM_NO_CHANGE: "Anda belum mengubah stok apa pun hari ini. Yakin tidak ada perubahan?",
  CONFIRM_SURPLUS:
    "Ada sisa di gudang yang lebih banyak dari catatan. Periksa lagi sebelum mengirim.",
  HOLIDAY_REJECTED: "Tanggal ini sudah ada data terisi, jadi tidak bisa ditandai libur.",
  OPENING_INCOMPLETE: "Hitung semua barang sebelum menyimpan stok awal.",
  WAREHOUSE_HAS_HISTORY:
    "Gudang ini sudah punya riwayat stok sebelum tanggal tersebut, jadi tidak bisa dijadikan stok awal.",
  REVENUE_LOCKED:
    "Laporan pemasukan tanggal ini sudah dikirim. Hubungi Super Admin untuk mengoreksi.",
  DAY_IS_HOLIDAY: "Tanggal ini ditandai libur, jadi tidak ada isian yang perlu dikirim.",
  CONFIRM_CANCEL_HOLIDAY: "Tanggal ini ditandai libur. Simpan tetap dan batalkan status libur?",
  CONFIRM_ZERO_REVENUE: "Total pemasukan hari ini Rp0. Yakin?",
  REASON_REQUIRED: "Tulis alasan singkat. Perubahan ini tercatat di log.",
  INVALID_AMOUNT: "Nominal harus berupa angka rupiah bulat, 0 atau lebih.",
  ATTENDANCE_LOCKED: "Absensi tanggal ini sudah diisi. Hubungi Super Admin untuk mengoreksi.",
  INVALID_HOURS: "Jam pulang harus setelah jam masuk, di hari yang sama.",
  OUTLET_LOCATION_NOT_SET: "Lokasi outlet belum diatur Super Admin, jadi absen belum bisa dipakai.",
  OUTSIDE_GEOFENCE: "Anda berada di luar area outlet, jadi belum bisa absen.",
  LOCATION_INACCURATE: "Lokasi HP kurang akurat. Coba lagi.",
  ALREADY_CLOCKED_IN: "Anda sudah absen masuk hari ini. Tekan Absen pulang saat selesai kerja.",
  NOT_CLOCKED_IN: "Anda belum absen masuk hari ini.",
  NOT_EMPLOYEE: "Akun ini tidak terhubung ke data karyawan.",
  BEFORE_OPENING: "Tanggal ini sebelum stok awal gudang. Pilih tanggal stok awal atau sesudahnya.",
  PAY_RATE_LOCKED:
    "Tarif ini sudah dipakai di bulan yang diakhiri, jadi tidak bisa diubah atau dihapus. Tambahkan tarif baru.",
  PAY_RATE_DATE_TAKEN: "Sudah ada tarif yang berlaku mulai tanggal itu.",
  EXPENSE_DESCRIPTION_REQUIRED: "Tulis keterangan untuk biaya lain-lain.",
  NOTHING_TO_REIMBURSE: "Pilih minimal satu pembelian yang belum dibayar.",
  REIMBURSEMENT_CANCELLED: "Pembayaran ini sudah dibatalkan.",
  MONTH_NOT_ENDED: "Bulan ini belum berakhir.",
  MONTH_ORDER: "Akhiri dulu bulan sebelumnya.",
  MONTH_CONFIRM_MISMATCH: "Ketik nama bulan untuk mengakhiri bulan.",
  IMPORT_INVALID: "Berkas impor masih punya baris yang salah. Perbaiki lalu unggah lagi.",
  FILE_UNREADABLE: "Berkas tidak bisa dibaca. Unggah berkas Excel (.xlsx) sesuai format.",
  TOO_MANY_ATTEMPTS: "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.",
  EMPLOYEE_HAS_ACCOUNT: "Karyawan ini sudah punya akun.",
  SUPER_ADMIN_RESET:
    "Kata sandi akun Super Admin hanya bisa diganti oleh pemiliknya lewat menu Ganti kata sandi.",
  EMPLOYEE_INACTIVE: "Aktifkan karyawan ini dulu sebelum mengatur akunnya.",
  REIMBURSE_CONFLICT: "Sebagian pembelian baru saja dibayar. Muat ulang halaman.",
  INVALID_INPUT: "Periksa lagi isian Anda.",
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
