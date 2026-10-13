// Nominal rupiah bulat; null berarti kolom belum diisi.
export type Money = number | null;

export type ShiftRevenue = {
  shiftNumber: number;
  cash: Money;
  qris: Money;
};

export type ExpenseRow = {
  // Kunci baris di layar, bukan ID database.
  key: string;
  category: string;
  description: string;
  amount: Money;
};

// Isi form laporan keuangan harian outlet (Bagian 17.2).
export type DailyReportDraft = {
  shifts: ShiftRevenue[];
  goFood: Money;
  grabFood: Money;
  shopeeFood: Money;
  expenses: ExpenseRow[];
  // Kas, selisih, dan setor tunai disimpan sebagai isian sampai rumusnya dikonfirmasi client (T14).
  openingCash: Money;
  cashDeposit: Money;
  cashDifference: Money;
  filledBy: string;
  note: string;
};
