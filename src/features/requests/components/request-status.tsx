import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import type { StockRequestStatus } from "@/generated/prisma/enums";
import type { ShipmentDisplayStatus } from "@/server/services/shipment-queries";

// Status permintaan stok, sama di layar Super Admin dan admin outlet.
const statusStyle: Record<StockRequestStatus, { tone: StatusTone; label: string }> = {
  // Alur diminta → disetujui → disiapkan → dikirim → diterima (keputusan 3 Desember 2026).
  pending: { tone: "pending", label: "Diminta" },
  // Hanya tampil bila kirimannya tidak ada lagi; biasanya status kiriman yang ditampilkan.
  approved: { tone: "idle", label: "Disetujui" },
  rejected: { tone: "late", label: "Ditolak" },
  cancelled: { tone: "idle", label: "Dibatalkan" },
};

// Permintaan yang disetujui menampilkan status kirimannya (Disiapkan, Dikirim, Diterima), supaya
// hijau baru muncul saat barang benar-benar sampai di outlet (keputusan 12 Desember 2026).
export function RequestStatusBadge({
  status,
  shipmentStatus = null,
}: {
  status: StockRequestStatus;
  shipmentStatus?: ShipmentDisplayStatus | null;
}) {
  if (status === "approved" && shipmentStatus)
    return <ShipmentStatusBadge status={shipmentStatus} />;
  return <StatusBadge {...statusStyle[status]} />;
}
