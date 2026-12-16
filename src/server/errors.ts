// Galat bisnis: pesan ditampilkan apa adanya kepada pengguna.
export const errorMessages = {
  UNAUTHORIZED: "Anda tidak punya akses untuk tindakan ini.",
  ACCOUNT_INACTIVE: "Akun ini tidak aktif.",
  INVALID_CREDENTIALS: "Email atau kata sandi salah.",
  MONTH_CLOSED: "Bulan ini sudah diakhiri, data stoknya terkunci dan tidak bisa diubah.",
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
  CENTRAL_STOCK_SHORT: "Stok Pusat tidak cukup.",
  NOT_OUTLET: "Gudang tujuan harus gudang outlet.",
  SHIPMENT_RECEIVED:
    "Kiriman ini sudah diterima outlet, jadi tidak bisa diubah atau dibatalkan. Untuk barang yang kurang, putuskan selisihnya di rincian kiriman.",
  SHIPMENT_FROM_PURCHASE:
    "Kiriman ini dibuat dari pembelian langsung ke outlet. Ubah atau batalkan lewat pembeliannya.",
  PURCHASE_ITEMS_RECEIVED:
    "Barang pembelian ini sudah diterima outlet, jadi barang dan jumlahnya tidak bisa diubah.",
  SHIPMENT_ALREADY_RECEIVED: "Kiriman ini sudah diterima sebelumnya.",
  STOCKTAKE_NEGATIVE:
    "Hasil opname ini membuat stok Pusat minus karena barang yang dikirim sesudahnya.",
  STOCKTAKE_NOT_FOUND: "Belum ada opname Pusat pada tanggal ini.",
  STOCKTAKE_EXISTS:
    "Opname Pusat tanggal ini sudah dicatat. Bila ada yang keliru, koreksi isiannya dengan alasan.",
  STOCKTAKE_NOTE_REQUIRED: "Ada selisih dengan catatan. Tulis catatan opname (minimal 3 karakter).",
  STOCKTAKE_BEFORE_OPENING: "Isi stok awal Gudang Pusat dulu sebelum opname.",
  STOCKTAKE_DAY_LOCKED:
    "Opname Pusat tanggal ini sudah dicatat, jadi barang masuk atau keluar Pusat bertanggal ini tidak bisa diubah lagi. Catat dengan tanggal besok, atau koreksi opname-nya.",
  WASTE_COUNT_SENT:
    "Rekap stok tanggal ini sudah dikirim, jadi catatan barang terbuangnya tidak bisa diubah dari outlet. Hubungi Super Admin.",
  WASTE_EXCEEDS_STOCK: "Jumlah barang terbuang melebihi stok yang tercatat.",
  WASTE_CANCELLED: "Catatan barang terbuang ini sudah dibatalkan.",
  SHIPMENT_SENT:
    "Kiriman ini sudah dikirim, jadi isinya tidak bisa diubah lagi. Batalkan bila memang keliru.",
  SHIPMENT_NOT_SENT: "Kiriman ini masih disiapkan di Gudang Pusat dan belum dikirim.",
  SHIPMENT_CANCELLED: "Kiriman ini sudah dibatalkan, jadi tidak bisa diubah atau diterima.",
  SHIPMENT_PENDING:
    "Ada kiriman yang belum diterima. Periksa dan tekan Diterima dulu di menu Kiriman sebelum mengirim rekap stok.",
  SHORTFALL_NOTE_REQUIRED: "Ada barang yang diterima kurang. Tulis alasannya.",
  SHORTFALL_RESOLVED: "Selisih barang ini sudah diputuskan.",
  REQUEST_DECIDED:
    "Permintaan ini sudah diputuskan atau dibatalkan. Muat ulang halaman untuk melihat statusnya.",
  MONTH_HAS_OPEN_SHIPMENTS:
    "Masih ada kiriman yang belum diterima outlet atau selisih kiriman yang belum diputuskan di bulan ini.",
  ACCOUNT_NOT_OUTLET: "Admin outlet hanya bisa ditempatkan di outlet, bukan di Gudang Pusat.",
  FILE_INVALID: "Foto nota harus berupa gambar JPG, PNG, atau WEBP, maksimal 5 MB.",
  QUANTITY_MUST_BE_WHOLE: "Jumlah barang ini harus bilangan bulat karena satuannya pcs.",
  COUNT_LOCKED: "Laporan stok tanggal ini sudah dikirim. Hubungi Super Admin untuk mengoreksi.",
  COUNT_NOT_SENT: "Laporan stok tanggal ini belum dikirim, jadi belum ada yang bisa dikoreksi.",
  COUNT_DATE_NOT_ALLOWED:
    "Laporan hanya bisa dikirim untuk hari ini atau kemarin. Hubungi Super Admin.",
  CONFIRM_NO_CHANGE: "Anda belum mengubah stok apa pun hari ini. Yakin tidak ada perubahan?",
  CONFIRM_SURPLUS:
    "Ada sisa di gudang yang lebih banyak dari catatan. Periksa lagi sebelum mengirim.",
  HOLIDAY_REJECTED: "Tanggal ini sudah ada data terisi, jadi tidak bisa ditandai libur.",
  OPENING_INCOMPLETE: "Hitung semua barang sebelum menyimpan stok awal.",
  WAREHOUSE_HAS_HISTORY: "Stok awal gudang ini sudah tercatat, jadi tidak bisa diatur ulang.",
  OPENING_AFTER_MOVEMENT:
    "Gudang ini sudah punya catatan stok sebelum tanggal tersebut. Pilih tanggal yang lebih awal.",
  DAY_IS_HOLIDAY: "Tanggal ini ditandai libur, jadi tidak ada isian yang perlu dikirim.",
  CONFIRM_CANCEL_HOLIDAY: "Tanggal ini ditandai libur. Simpan tetap dan batalkan status libur?",
  REASON_REQUIRED: "Tulis alasan singkat. Perubahan ini tercatat di log.",
  BEFORE_OPENING: "Tanggal ini sebelum stok awal gudang. Pilih tanggal stok awal atau sesudahnya.",
  MONTH_NOT_ENDED: "Bulan ini belum berakhir.",
  MONTH_ORDER: "Akhiri dulu bulan sebelumnya.",
  MONTH_CONFIRM_MISMATCH: "Ketik nama bulan untuk mengakhiri bulan.",
  TOO_MANY_ATTEMPTS: "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.",
  SUPER_ADMIN_ACCOUNT:
    "Akun Super Admin hanya bisa diubah oleh pemiliknya. Kata sandinya diganti lewat menu Ganti kata sandi.",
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
