// Format angka Indonesia: titik untuk ribuan, koma untuk desimal (Bagian 5.6).
const quantityFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 3,
});

export function formatQuantity(value: number, unit?: string) {
  const formatted = quantityFormatter.format(value);
  return unit ? `${formatted} ${unit}` : formatted;
}

// Nama bulan dan hari memakai tabel sendiri, bukan pengaturan bahasa peramban, supaya hasil di
// server dan peramban selalu sama (spesifikasi 3.1). Nama bulan ditulis lengkap (keputusan pemilik
// 22 Okt), misalnya "Oktober 2026".
export const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;
export const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;

function partsOf(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return { year, month, day };
}

// "2026-10" menjadi "Oktober 2026".
export function formatMonth(month: string) {
  const { year, month: number } = partsOf(`${month}-01`);
  return `${MONTH_NAMES[number - 1]} ${year}`;
}

// Tanggal panjang "Selasa, 13 Oktober 2026" dari waktu sekarang di WIB.
export function formatLongDate(date: Date) {
  const key = toDateKey(date);
  const weekday = new Date(`${key}T00:00:00.000Z`).getUTCDay();
  return `${DAY_NAMES[weekday]}, ${formatDateKey(key)}`;
}

// Nama hari dari tanggal bisnis "2026-10-16", misalnya "Jumat".
export function weekdayOfKey(key: string) {
  return DAY_NAMES[new Date(`${key}T00:00:00.000Z`).getUTCDay()];
}

// Tanggal bisnis tanpa tahun, misalnya "16 Oktober". Untuk daftar yang semuanya di tahun berjalan.
export function formatDayMonthKey(key: string) {
  const { month, day } = partsOf(key);
  return `${day} ${MONTH_NAMES[month - 1]}`;
}

// Tanggal tanpa tahun, misalnya "13 Oktober".
export function formatShortDate(date: Date) {
  const { month, day } = partsOf(toDateKey(date));
  return `${day} ${MONTH_NAMES[month - 1]}`;
}

// Contoh: "12 Oktober 2026, 21.45".
export function formatDateTime(date: Date) {
  return `${formatDateKey(toDateKey(date))}, ${formatClock(date)}`;
}

// Tanggal WIB dalam bentuk "2026-10-12", untuk dibandingkan dengan kolom isian tanggal.
export function toDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(date);
}

const clockFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

// Jam saja, misalnya "21.45".
export function formatClock(date: Date) {
  return clockFormatter.format(date);
}

const unitLabels: Record<string, string> = {
  liter: "liter",
  ml: "ml",
  kg: "kg",
  gram: "gram",
  pcs: "pcs",
  pack: "pack",
};

export function formatUnit(unit: string) {
  return unitLabels[unit] ?? unit;
}

// Tanggal bisnis "2026-10-16" ditulis "16 Oktober 2026".
export function formatDateKey(key: string) {
  const { year, month, day } = partsOf(key);
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}
