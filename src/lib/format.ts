// Format angka Indonesia: titik untuk ribuan, koma untuk desimal (Bagian 5.6).
const quantityFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 3,
});

const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatQuantity(value: number, unit?: string) {
  const formatted = quantityFormatter.format(value);
  return unit ? `${formatted} ${unit}` : formatted;
}

export function formatRupiah(value: number) {
  return rupiahFormatter.format(value);
}

// Tanggal dan batas waktu memakai WIB (T21).
const longDateFormatter = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

export function formatLongDate(date: Date) {
  return longDateFormatter.format(date);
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

const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Jakarta",
});

export function formatShortDate(date: Date) {
  return shortDateFormatter.format(date);
}

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

// Contoh: "12 Okt 2026, 21.45".
export function formatDateTime(date: Date) {
  return dateTimeFormatter.format(date);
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

const shortDayFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// Tanggal bisnis "2026-10-16" ditulis "16 Okt 2026".
export function formatDateKey(key: string) {
  return shortDayFormatter.format(new Date(`${key}T00:00:00.000Z`));
}
