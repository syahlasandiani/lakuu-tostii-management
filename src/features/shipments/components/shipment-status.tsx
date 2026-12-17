import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { todayKey, toDbDate, type DateKey } from "@/server/time";
import type { ShipmentDisplayStatus } from "@/server/services/shipment-queries";

// Warna mengikuti arti: kuning = masih menunggu tindakan (Disiapkan menunggu Kirim, Dikirim menunggu
// diterima outlet, selisih menunggu keputusan Super Admin), hijau = selesai, abu = batal. Merah
// tidak dipakai karena kiriman bukan lewat batas waktu.
// Status kiriman yang sama di layar Super Admin dan admin outlet.
const statusStyle: Record<ShipmentDisplayStatus, { tone: StatusTone; label: string }> = {
  prepared: { tone: "pending", label: "Disiapkan" },
  in_transit: { tone: "pending", label: "Dikirim" },
  received: { tone: "done", label: "Diterima" },
  shortfall_open: { tone: "pending", label: "Diterima kurang" },
  shortfall_done: { tone: "done", label: "Diterima, selisih diputuskan" },
  cancelled: { tone: "idle", label: "Dibatalkan" },
};

// Selisih hari kalender (zona bisnis) antara tanggal kirim dan hari ini.
function daysSince(date: DateKey) {
  return Math.round((toDbDate(todayKey()).getTime() - toDbDate(date).getTime()) / 86_400_000);
}

// `since` (tanggal kirim) menambahkan lama perjalanan pada kiriman yang masih Dikirim, supaya
// kiriman yang tertahan berhari-hari terlihat berbeda dari yang baru berangkat.
export function ShipmentStatusBadge({
  status,
  since,
}: {
  status: ShipmentDisplayStatus;
  since?: DateKey;
}) {
  const style = statusStyle[status];
  const days = status === "in_transit" && since ? daysSince(since) : 0;
  return (
    <StatusBadge {...style} label={days >= 1 ? `${style.label} · ${days} hari` : style.label} />
  );
}
