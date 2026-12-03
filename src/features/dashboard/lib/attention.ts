import { CalendarX, PackagePlus, PackageX, Truck, type LucideIcon } from "lucide-react";

import { formatDateKey } from "@/lib/format";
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
