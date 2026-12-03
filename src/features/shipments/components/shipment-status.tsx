import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import type { ShipmentDisplayStatus } from "@/server/services/shipment-queries";

// Status kiriman yang sama di layar Super Admin dan admin outlet.
const statusStyle: Record<ShipmentDisplayStatus, { tone: StatusTone; label: string }> = {
  prepared: { tone: "pending", label: "Disiapkan" },
  in_transit: { tone: "pending", label: "Dikirim" },
  received: { tone: "done", label: "Diterima" },
  shortfall_open: { tone: "late", label: "Diterima kurang" },
  shortfall_done: { tone: "done", label: "Diterima, selisih diputuskan" },
  cancelled: { tone: "idle", label: "Dibatalkan" },
};

export function ShipmentStatusBadge({ status }: { status: ShipmentDisplayStatus }) {
  return <StatusBadge {...statusStyle[status]} />;
}
