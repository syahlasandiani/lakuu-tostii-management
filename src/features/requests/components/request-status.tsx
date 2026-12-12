import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import type { StockRequestStatus } from "@/generated/prisma/enums";
import type { ShipmentDisplayStatus } from "@/server/services/shipment-queries";
import { todayKey, toDbDate } from "@/server/time";

// Status permintaan stok, sama di layar Super Admin dan admin outlet.
const statusStyle: Record<StockRequestStatus, { tone: StatusTone; label: string }> = {
  // Alur diminta → disetujui → disiapkan → dikirim → diterima (keputusan 3 Desember 2026).
  pending: { tone: "pending", label: "Diminta" },
  // Hanya tampil bila kirimannya tidak ada lagi; biasanya status kiriman yang ditampilkan.
  approved: { tone: "idle", label: "Disetujui" },
  rejected: { tone: "late", label: "Ditolak" },
  cancelled: { tone: "idle", label: "Dibatalkan" },
};

// Selisih hari kalender (zona bisnis) antara hari permintaan dibuat dan hari ini.
function daysSince(date: Date) {
  return Math.round(
    (toDbDate(todayKey()).getTime() - toDbDate(todayKey(date)).getTime()) / 86_400_000,
  );
}

// Permintaan yang disetujui menampilkan status kirimannya (Disiapkan, Dikirim, Diterima), supaya
// hijau baru muncul saat barang benar-benar sampai di outlet (keputusan 12 Desember 2026).
// `since` (waktu permintaan dibuat) menambahkan lama menunggu pada permintaan yang masih Diminta,
// sama seperti kiriman yang masih Dikirim, supaya permintaan yang terlupa terlihat.
export function RequestStatusBadge({
  status,
  shipmentStatus = null,
  since,
}: {
  status: StockRequestStatus;
  shipmentStatus?: ShipmentDisplayStatus | null;
  since?: Date;
}) {
  if (status === "approved" && shipmentStatus)
    return <ShipmentStatusBadge status={shipmentStatus} />;
  const style = statusStyle[status];
  const days = status === "pending" && since ? daysSince(since) : 0;
  return (
    <StatusBadge {...style} label={days >= 1 ? `${style.label} · ${days} hari` : style.label} />
  );
}
