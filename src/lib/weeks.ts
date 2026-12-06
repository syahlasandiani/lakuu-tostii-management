// Minggu dalam satu rentang tanggal (Tahap 3 #14): Senin sampai Minggu, dipotong di awal dan akhir
// rentang, jadi minggu pertama dan terakhir sebuah bulan bisa kurang dari 7 hari.

export type WeekRange = { from: string; to: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const toTime = (key: string) => Date.parse(`${key}T00:00:00.000Z`);
const toKey = (time: number) => new Date(time).toISOString().slice(0, 10);

export function weeksBetween(from: string, to: string): WeekRange[] {
  const weeks: WeekRange[] = [];
  let start = toTime(from);
  const end = toTime(to);
  while (start <= end) {
    // getUTCDay: 0 = Minggu. Hari tersisa sampai Minggu.
    const toSunday = (7 - new Date(start).getUTCDay()) % 7;
    const stop = Math.min(start + toSunday * DAY_MS, end);
    weeks.push({ from: toKey(start), to: toKey(stop) });
    start = stop + DAY_MS;
  }
  return weeks;
}

// Minggu yang memuat tanggal itu (indeks), atau -1.
export function weekIndexOf(weeks: WeekRange[], date: string) {
  return weeks.findIndex((week) => week.from <= date && date <= week.to);
}
