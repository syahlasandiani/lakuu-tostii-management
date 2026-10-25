import { StatusBadge, toneStyle, type StatusTone } from "@/components/shared/status-badge";
import { stockStatusLabel } from "@/features/stock/lib/stock-status";
import type { StockStatus } from "@/features/stock/types";

// Status stok memakai pil bertitik yang sama dengan status lain: Tersedia (hijau), Stok Rendah
// (kuning), Habis (merah).
const stockTone: Record<StockStatus, StatusTone> = {
  in_stock: "done",
  low_stock: "pending",
  out_of_stock: "late",
};

export const stockStatusColor: Record<StockStatus, { dot: string }> = {
  in_stock: { dot: toneStyle.done.dot },
  low_stock: { dot: toneStyle.pending.dot },
  out_of_stock: { dot: toneStyle.late.dot },
};

export function StockStatusBadge({ status }: { status: StockStatus }) {
  return <StatusBadge tone={stockTone[status]} label={stockStatusLabel[status]} />;
}
