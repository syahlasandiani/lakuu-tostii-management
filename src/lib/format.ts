// Format angka Indonesia: titik untuk ribuan, koma untuk desimal (Bagian 5.6).
const quantityFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 3,
});

const rupiahNumber = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function formatQuantity(value: number, unit?: string) {
  const formatted = quantityFormatter.format(value);
  return unit ? `${formatted} ${unit}` : formatted;
}

// Spesifikasi 3.2: "Rp1.570.000" tanpa spasi; negatif "-Rp75.000".
export function formatRupiah(value: number) {
  const text = `Rp${rupiahNumber.format(Math.abs(value))}`;
  return value < 0 && Math.round(value) !== 0 ? `-${text}` : text;
}

// Harga per satuan boleh berdesimal (maks. 2 angka): "Rp17.000,5".
const priceNumber = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
export function formatPrice(value: number) {
  return `Rp${priceNumber.format(value)}`;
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

// Angka bulat dengan titik ribuan, tanpa "Rp". Dipakai di kolom isian nominal.
const thousandsFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

export function formatThousands(value: number) {
  return thousandsFormatter.format(value);
}

// Rupiah ringkas untuk grafik: 1.038.400 menjadi "1,04 jt", 51.400 menjadi "51 rb".
export function formatCompactRupiah(value: number) {
  if (value >= 1_000_000) {
    return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value / 1_000_000)} jt`;
  }
  if (value >= 1_000) {
    return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value / 1_000)} rb`;
  }
  return String(value);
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

// Lama waktu dari menit, dibulatkan ke menit: "45 menit", "3 jam 20 menit", "1 hari 4 jam".
// Mulai 1 hari, menit tidak ditulis lagi.
export function formatDuration(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const rest = total % 60;
  if (days > 0) return hours > 0 ? `${days} hari ${hours} jam` : `${days} hari`;
  if (hours > 0) return rest > 0 ? `${hours} jam ${rest} menit` : `${hours} jam`;
  return `${rest} menit`;
}
