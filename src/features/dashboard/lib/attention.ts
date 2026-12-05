import {
  Ban,
  CalendarX,
  ClipboardCheck,
  PackagePlus,
  PackageX,
  ShoppingCart,
  TrendingUp,
  Truck,
  type LucideIcon,
} from "lucide-react";

import { formatDateKey } from "@/lib/format";
import { formatIncrease } from "@/lib/price-alert";
import type { AttentionItem } from "@/server/services/attention";

// Satu hal yang perlu ditindaklanjuti (Super Admin atau admin outlet), seperti yang tampil di lonceng notifikasi.
export type ActionItem = {
  key: string;
  icon: LucideIcon;
  title: string;
  detail?: string;
  href: string;
  // Teks tombol, misalnya "Periksa" atau "Koreksi".
  actionLabel: string;
};

// Teks, ikon, dan tautan untuk setiap hal yang perlu ditindaklanjuti di lonceng notifikasi.
export function toActionItem(item: AttentionItem): ActionItem {
  if (item.kind === "late_report") {
    return {
      key: `late-${item.outletId}`,
      icon: CalendarX,
      title: `${item.outletName}: rekap stok kemarin belum dikirim`,
      detail: formatDateKey(item.date),
      href: `/super/stock/counts/${item.outletId}?date=${item.date}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "own_late_report") {
    return {
      key: "own-late",
      icon: CalendarX,
      title: "Rekap stok kemarin belum dikirim",
      detail: formatDateKey(item.date),
      href: `/outlet/counts?date=${item.date}`,
      actionLabel: "Isi",
    };
  }
  if (item.kind === "incoming_shipment") {
    return {
      key: `incoming-${item.shipmentId}`,
      icon: Truck,
      title: "Kiriman menunggu diterima",
      detail: `${item.number} · dikirim ${formatDateKey(item.date)}`,
      href: `/outlet/shipments/${item.shipmentId}`,
      actionLabel: "Periksa",
    };
  }
  if (item.kind === "stock_request") {
    return {
      key: `request-${item.requestId}`,
      icon: PackagePlus,
      title: `${item.outletName} meminta barang dari Pusat`,
      detail: `${item.itemCount} barang · setujui atau tolak`,
      href: `/super/stock/requests/${item.requestId}`,
      actionLabel: "Proses",
    };
  }
  if (item.kind === "shipment_unsent") {
    return {
      key: `shipment-${item.shipmentId}`,
      icon: Truck,
      title: `Kiriman ke ${item.outletName} masih disiapkan`,
      detail: `Tanggal kirim ${formatDateKey(item.date)}, belum ditekan Kirim`,
      href: `/super/stock/shipments/${item.shipmentId}`,
      actionLabel: "Kirim",
    };
  }
  if (item.kind === "shopping_needed") {
    return {
      key: "shopping",
      icon: ShoppingCart,
      title: `${item.itemCount} barang Pusat perlu dibeli`,
      detail: "Stok di bawah minimum",
      href: "/super/stock/shopping",
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "price_increase") {
    const [first, ...rest] = item.items;
    return {
      key: `price-${item.purchaseId}`,
      icon: TrendingUp,
      title:
        rest.length === 0
          ? `Harga ${first.name} naik ${formatIncrease(first.increase)}`
          : `Harga ${item.items.length} barang naik`,
      detail: `${rest.length === 0 ? "" : `${item.items.map((entry) => `${entry.name} +${formatIncrease(entry.increase)}`).join(", ")} · `}Pembelian ${formatDateKey(item.date)}, dibanding rata-rata 90 hari`,
      href: `/super/stock/purchases/${item.purchaseId}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "stocktake_due") {
    return {
      key: "stocktake-due",
      icon: ClipboardCheck,
      title: "Waktunya opname Gudang Pusat",
      detail: `Terakhir ${formatDateKey(item.since)} · ${item.days} hari lalu`,
      href: "/super/stock/stocktake",
      actionLabel: "Opname",
    };
  }
  if (item.kind === "own_today_report") {
    return {
      key: "own-today",
      icon: CalendarX,
      title: "Rekap stok hari ini belum dikirim",
      detail: formatDateKey(item.date),
      href: "/outlet/counts",
      actionLabel: "Isi",
    };
  }
  if (item.kind === "own_low_stock") {
    return {
      key: "own-low",
      icon: PackagePlus,
      title: `${item.itemCount} barang di bawah stok minimum`,
      detail: "Belum diminta ke Gudang Pusat",
      href: "/outlet/requests/new",
      actionLabel: "Minta",
    };
  }
  if (item.kind === "request_rejected") {
    return {
      key: `rejected-${item.requestId}`,
      icon: Ban,
      title: `Permintaan ${item.number} ditolak`,
      detail: item.reason ?? undefined,
      href: `/outlet/requests/${item.requestId}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "shipment_cancelled") {
    return {
      key: `cancelled-${item.shipmentId}`,
      icon: Ban,
      title: `Kiriman ${item.number} dibatalkan`,
      detail: item.reason ?? undefined,
      href: `/outlet/shipments/${item.shipmentId}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "shipment_pending") {
    return {
      key: `shipment-${item.shipmentId}`,
      icon: Truck,
      title: `Kiriman ke ${item.outletName} belum diterima outlet`,
      detail: `Dikirim ${formatDateKey(item.date)}`,
      href: `/super/stock/shipments/${item.shipmentId}`,
      actionLabel: "Periksa",
    };
  }
  return {
    key: `shortfall-${item.shipmentId}`,
    icon: PackageX,
    title: `Kiriman ke ${item.outletName} diterima kurang`,
    detail: `Dikirim ${formatDateKey(item.date)} · putuskan selisihnya`,
    href: `/super/stock/shipments/${item.shipmentId}`,
    actionLabel: "Putuskan",
  };
}
