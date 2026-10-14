import "server-only";

// Semua penentuan "hari ini" dan bulan memakai zona waktu bisnis (WIB), bukan zona server.
export const APP_TIMEZONE = process.env.APP_TIMEZONE ?? "Asia/Jakarta";

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE });

// Tanggal bisnis dalam bentuk "2026-10-14".
export type DateKey = string;

export function todayKey(now: Date = new Date()): DateKey {
  return dateKeyFormatter.format(now);
}

// Kolom @db.Date disimpan Prisma sebagai tengah malam UTC.
export function toDbDate(key: DateKey): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function fromDbDate(date: Date): DateKey {
  return date.toISOString().slice(0, 10);
}

export function isValidDateKey(key: string): key is DateKey {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && fromDbDate(toDbDate(key)) === key;
}

// Tanggal 1 pada bulan yang sama.
export function monthStartKey(key: DateKey): DateKey {
  return `${key.slice(0, 7)}-01`;
}
