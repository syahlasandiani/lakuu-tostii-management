import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import type { ShipmentDisplayStatus } from "@/server/services/shipment-queries";

// Status kiriman yang sama di layar Super Admin dan admin outlet.
const statusStyle: Record<ShipmentDisplayStatus, { tone: StatusTone; label: string }> = {
  in_transit: { tone: "pending", label: "Diantar" },
  received: { tone: "done", label: "Diterima" },
  shortfall_open: { tone: "late", label: "Diterima kurang" },
  shortfall_done: { tone: "done", label: "Diterima, selisih diputuskan" },
};

export function ShipmentStatusBadge({ status }: { status: ShipmentDisplayStatus }) {
  return <StatusBadge {...statusStyle[status]} />;
}
