import "server-only";

import { formatMonth } from "@/lib/format";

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

// Tanggal sesudahnya, misalnya "2026-10-31" menjadi "2026-11-01".
export function nextDateKey(key: DateKey): DateKey {
  const date = toDbDate(key);
  date.setUTCDate(date.getUTCDate() + 1);
  return fromDbDate(date);
}

// Tanggal sebelumnya, misalnya "2026-11-01" menjadi "2026-10-31".
export function previousDateKey(key: DateKey): DateKey {
  const date = toDbDate(key);
  date.setUTCDate(date.getUTCDate() - 1);
  return fromDbDate(date);
}

// Bulan dari parameter URL ("2026-10"); bila kosong atau salah, bulan ini.
export function monthFromParam(value: unknown) {
  const month =
    typeof value === "string" && /^\d{4}-\d{2}$/.test(value) ? value : todayKey().slice(0, 7);
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    month,
    from: `${month}-01`,
    to: `${month}-${String(lastDay).padStart(2, "0")}`,
    // "Oktober 2026"; juga teks konfirmasi Akhiri bulan.
    label: formatMonth(month),
  };
}

const clockFormatter = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: APP_TIMEZONE,
});

// Tanggal 1 sampai tanggal yang sama bulan lalu (dipotong ke akhir bulan bila bulan lalu lebih
// pendek), untuk perbandingan bulan berjalan.
export function samePeriodLastMonth(today: DateKey) {
  const [year, month, day] = today.split("-").map(Number);
  const previous = new Date(Date.UTC(year, month - 2, 1));
  const key = `${previous.getUTCFullYear()}-${String(previous.getUTCMonth() + 1).padStart(2, "0")}`;
  const lastDay = new Date(
    Date.UTC(previous.getUTCFullYear(), previous.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return {
    from: `${key}-01` as DateKey,
    to: `${key}-${String(Math.min(day, lastDay)).padStart(2, "0")}` as DateKey,
  };
}

// Jam "HH:MM" di zona bisnis untuk suatu waktu.
export function clockKey(date: Date) {
  return clockFormatter.format(date);
}

// Waktu dari tanggal bisnis dan jam "HH:MM" di zona bisnis, misalnya ("2026-10-18", "07:30").
export function zonedDateTime(dateKey: DateKey, clock: string) {
  const [hour, minute] = clock.split(":").map(Number);
  const [year, month, day] = dateKey.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  // Selisih zona pada saat itu: bandingkan jam di zona bisnis dengan jam UTC tebakan.
  const shown = clockKey(new Date(guess)).split(":").map(Number);
  const shownDay = todayKey(new Date(guess));
  let offsetMinutes = shown[0] * 60 + shown[1] - (hour * 60 + minute);
  if (shownDay > dateKey) offsetMinutes += 24 * 60;
  if (shownDay < dateKey) offsetMinutes -= 24 * 60;
  return new Date(guess - offsetMinutes * 60_000);
}
