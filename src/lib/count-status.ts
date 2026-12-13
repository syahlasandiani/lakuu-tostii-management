import type { StatusTone } from "@/components/shared/status-badge";
import { formatClock, formatDateKey, toDateKey } from "@/lib/format";

// Jam batas harian (spesifikasi 3.1): lewat pukul 23.00 rekap stok yang belum dikirim ditandai
// "Lewat batas". Isian tidak dikunci karena jam.
export const DAILY_DEADLINE = "23:00";

// Satu nama dan satu warna untuk status rekap stok di semua halaman (Dashboard, Rekap Stok outlet,
// Koreksi): Belum dikirim (kuning), Lewat batas (merah), Terkirim (hijau), Libur (abu).
export function countStatus(
  day: { date: string; status: "open" | "completed" | "holiday"; noChange?: boolean },
  today: string,
  pastDeadline: boolean,
): { tone: StatusTone; label: string } {
  if (day.status === "holiday") return { tone: "holiday", label: "Libur" };
  if (day.status === "completed") {
    return { tone: "done", label: day.noChange ? "Terkirim, tanpa perubahan" : "Terkirim" };
  }
  const late = day.date < today || (day.date === today && pastDeadline);
  return late
    ? { tone: "late", label: "Lewat batas" }
    : { tone: "pending", label: "Belum dikirim" };
}

// Satu kalimat jejak koreksi, sama di halaman Super Admin dan outlet:
// "Dikoreksi Fasya, pukul 13.40 · Salah hitung". Tanggal ditulis bila koreksinya di hari lain.
export function correctionText(
  correction: { by: string; at: string; reason: string | null; times: number },
  recapDate: string,
): string {
  const at = new Date(correction.at);
  const day = toDateKey(at);
  const when = `${day === recapDate ? "" : `${formatDateKey(day)} `}pukul ${formatClock(at)}`;
  const who =
    correction.times > 1
      ? `Dikoreksi ${correction.times} kali, terakhir oleh ${correction.by}`
      : `Dikoreksi ${correction.by}`;
  return `${who}, ${when}${correction.reason ? ` · ${correction.reason}` : ""}`;
}
