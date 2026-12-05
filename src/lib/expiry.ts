// Batas peringatan kedaluwarsa (Tahap 2 #10), dipakai server dan tampilan.
// ASUMSI (menunggu client): peringatan mulai H-7, mendesak mulai H-3, dan barang yang sudah lewat
// diingatkan paling lama 30 hari sesudah tanggal kedaluwarsanya.
export const EXPIRY_WARNING_DAYS = 7;
export const EXPIRY_URGENT_DAYS = 3;
export const EXPIRED_REMINDER_DAYS = 30;

export function expiryLevel(daysLeft: number) {
  if (daysLeft < 0) return "expired" as const;
  if (daysLeft <= EXPIRY_URGENT_DAYS) return "urgent" as const;
  return "soon" as const;
}
