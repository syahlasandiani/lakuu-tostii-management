import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import type { StockRequestStatus } from "@/generated/prisma/enums";

// Status permintaan stok, sama di layar Super Admin dan admin outlet.
const statusStyle: Record<StockRequestStatus, { tone: StatusTone; label: string }> = {
  // Alur diminta → disetujui → disiapkan → dikirim → diterima (keputusan 3 Desember 2026).
  pending: { tone: "pending", label: "Diminta" },
  approved: { tone: "done", label: "Disetujui" },
  rejected: { tone: "late", label: "Ditolak" },
  cancelled: { tone: "idle", label: "Dibatalkan" },
};

export function RequestStatusBadge({ status }: { status: StockRequestStatus }) {
  return <StatusBadge {...statusStyle[status]} />;
}
