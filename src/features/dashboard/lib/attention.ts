import { CalendarX, UserX } from "lucide-react";

import type { ActionItem } from "@/features/dashboard/components/action-list";
import { formatDateKey } from "@/lib/format";
import type { AttentionItem } from "@/server/services/attention";

// Teks, ikon, dan tautan untuk setiap hal yang perlu ditindaklanjuti; sama di Dashboard dan di
// lonceng notifikasi.
export function toActionItem(item: AttentionItem): ActionItem {
  if (item.kind === "late_report") {
    const missing = item.missing
      .map((kind) => (kind === "count" ? "rekap stok" : "laporan pemasukan"))
      .join(" dan ");
    return {
      key: `late-${item.outletId}`,
      icon: CalendarX,
      title: `${item.outletName}: ${missing} kemarin belum dikirim`,
      detail: formatDateKey(item.date),
      href: `/super/stock/correction/${item.outletId}?date=${item.date}`,
      actionLabel: "Periksa",
    };
  }
  return {
    key: `open-${item.employeeId}-${item.date}`,
    icon: UserX,
    title: `${item.name} belum absen pulang`,
    detail: formatDateKey(item.date),
    href: `/super/employees/${item.employeeId}?month=${item.date.slice(0, 7)}`,
    actionLabel: "Lengkapi",
  };
}
