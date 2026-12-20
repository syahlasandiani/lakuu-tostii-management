import {
  Activity,
  Ban,
  CalendarClock,
  CalendarX,
  CircleCheck,
  ClipboardCheck,
  ClipboardList,
  FilePen,
  Package,
  PackageCheck,
  PackagePlus,
  PackageX,
  ShoppingCart,
  Truck,
  type LucideIcon,
} from "lucide-react";

import { formatDateKey, formatMonth, formatQuantity, formatUnit } from "@/lib/format";
import { expiryLevel } from "@/lib/expiry";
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
  // "urgent": ditandai merah di lonceng (misalnya kedaluwarsa H-3 atau sudah lewat).
  tone?: "urgent";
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
    // Dikirim sebelum hari ini dan sudah lewat pukul 08.00: diingatkan dengan tanda merah.
    return {
      key: `incoming-${item.shipmentId}`,
      icon: Truck,
      title: item.late ? "Kiriman belum ditekan Diterima" : "Kiriman sudah dikirim dari Pusat",
      detail: item.late
        ? `${item.number} · dikirim ${formatDateKey(item.date)}. Bila barang sudah sampai, periksa lalu tekan Diterima.`
        : `${item.number} · periksa dan tekan Diterima setelah barang sampai`,
      href: `/outlet/shipments/${item.shipmentId}`,
      actionLabel: "Periksa",
      tone: item.late ? "urgent" : undefined,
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
      href: `/super/stock?warehouse=${item.warehouseId}&status=restock`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "expiry") {
    const unit = formatUnit(item.unit);
    const amount = `±${formatQuantity(Number(item.quantity), unit)}`;
    const when =
      item.daysLeft < 0
        ? `sudah kedaluwarsa ${formatDateKey(item.expiresOn)}`
        : item.daysLeft === 0
          ? "kedaluwarsa hari ini"
          : `kedaluwarsa ${formatDateKey(item.expiresOn)} (${item.daysLeft} hari lagi)`;
    // Paling banyak tiga lokasi supaya notifikasi tetap ringkas.
    const shown = item.locations
      .slice(0, 3)
      .map((location) => `${location.name} ${formatQuantity(Number(location.quantity), unit)}`);
    const more = item.locations.length - shown.length;
    const where = `${shown.join(", ")}${more > 0 ? `, +${more} lokasi lain` : ""}`;
    return {
      key: `expiry-${item.purchaseId}-${item.itemId}`,
      icon: CalendarClock,
      title: `${item.name} ${amount} ${when}`,
      detail:
        item.daysLeft < 0
          ? `Stok sekarang: ${where}. Bila dibuang, catat sebagai barang terbuang (kedaluwarsa).`
          : `Stok sekarang: ${where}. Dari pembelian ${formatDateKey(item.purchaseDate)}.`,
      href: `/super/items/${item.itemId}`,
      actionLabel: "Lihat",
      tone: expiryLevel(item.daysLeft) === "soon" ? undefined : "urgent",
    };
  }
  if (item.kind === "unusual_usage") {
    const [first] = item.items;
    const unit = formatUnit(first.unit);
    return {
      key: `usage-${item.outletId}-${item.date}`,
      icon: Activity,
      title:
        item.items.length === 1
          ? `${item.outletName}: pemakaian ${first.name} tidak biasa`
          : `${item.outletName}: pemakaian ${item.items.length} barang tidak biasa`,
      detail: `${formatDateKey(item.date)} · ${first.name} dipakai ${formatQuantity(Number(first.usage), unit)}, biasanya ±${formatQuantity(Number(first.average), unit)} per hari`,
      href: `/super/stock/counts/${item.outletId}?date=${item.date}`,
      actionLabel: "Periksa",
    };
  }
  if (item.kind === "stocktake_due") {
    return {
      key: "stocktake-due",
      icon: ClipboardCheck,
      title: "Waktunya opname bulanan Gudang Pusat",
      detail: `Belum ada opname ${formatMonth(item.month)}${item.last ? ` · terakhir ${formatDateKey(item.last)}` : ""}`,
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
  if (item.kind === "shipment_prepared") {
    return {
      key: `prepared-${item.shipmentId}`,
      icon: Package,
      title: `Kiriman ${item.number} disiapkan di Pusat`,
      detail: `Tanggal kirim ${formatDateKey(item.date)}`,
      href: `/outlet/shipments/${item.shipmentId}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "request_approved") {
    return {
      key: `approved-${item.requestId}`,
      icon: CircleCheck,
      title: `Permintaan ${item.number} disetujui`,
      detail: item.shipment ? `Disiapkan sebagai kiriman ${item.shipment}` : undefined,
      href: `/outlet/requests/${item.requestId}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "count_corrected") {
    return {
      key: `corrected-${item.date}`,
      icon: FilePen,
      title: `Rekap stok ${formatDateKey(item.date)} dikoreksi Super Admin`,
      detail: `${item.itemCount} barang diubah${item.reason ? ` · ${item.reason}` : ""}`,
      href: `/outlet/counts?date=${item.date}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "shipment_received") {
    return {
      key: `received-${item.shipmentId}`,
      icon: PackageCheck,
      title: `${item.outletName} menerima kiriman ${item.number}`,
      detail: item.short ? "Diterima kurang, selisih sudah diputuskan" : "Diterima lengkap",
      href: `/super/stock/shipments/${item.shipmentId}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "report_in") {
    return {
      key: `report-${item.outletId}-${item.date}`,
      icon: ClipboardList,
      title: `${item.outletName} mengirim rekap stok`,
      detail: formatDateKey(item.date),
      href: `/super/stock/counts/${item.outletId}?date=${item.date}`,
      actionLabel: "Lihat",
    };
  }
  if (item.kind === "shipment_pending") {
    return {
      key: `shipment-${item.shipmentId}`,
      icon: Truck,
      title: `Kiriman ke ${item.outletName} belum diterima outlet`,
      detail: `Dikirim ${formatDateKey(item.date)} · belum ditekan Diterima`,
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

// Kabar: tidak menuntut tindakan, jadi tidak ikut angka lonceng dan tampil terpisah di bawahnya.
// Kabar sejenis yang lebih dari satu digabung jadi satu baris menuju daftarnya.
const NEWS_GROUPS: Partial<
  Record<
    AttentionItem["kind"],
    { icon: LucideIcon; title: (count: number) => string; href: string }
  >
> = {
  request_rejected: {
    icon: Ban,
    title: (n) => `${n} permintaan ditolak`,
    href: "/outlet/requests",
  },
  shipment_cancelled: {
    icon: Ban,
    title: (n) => `${n} kiriman dibatalkan`,
    href: "/outlet/shipments",
  },
  shipment_prepared: {
    icon: Package,
    title: (n) => `${n} kiriman disiapkan di Pusat`,
    href: "/outlet/shipments",
  },
  request_approved: {
    icon: CircleCheck,
    title: (n) => `${n} permintaan disetujui`,
    href: "/outlet/requests",
  },
  count_corrected: {
    icon: FilePen,
    title: (n) => `${n} rekap stok dikoreksi Super Admin`,
    href: "/outlet/audit",
  },
  shipment_received: {
    icon: PackageCheck,
    title: (n) => `${n} kiriman diterima outlet`,
    href: "/super/stock/shipments",
  },
  report_in: {
    icon: ClipboardList,
    title: (n) => `${n} rekap stok masuk`,
    href: "/super/stock/counts",
  },
};

// Isi lonceng: hal yang perlu ditindaklanjuti (dihitung di angka lonceng) dan kabar.
export function toBellItems(items: AttentionItem[]): { actions: ActionItem[]; news: ActionItem[] } {
  const actions = items.filter((item) => !(item.kind in NEWS_GROUPS)).map(toActionItem);
  const news: ActionItem[] = [];
  for (const [kind, group] of Object.entries(NEWS_GROUPS)) {
    const same = items.filter((item) => item.kind === kind);
    if (same.length === 1) news.push(toActionItem(same[0]));
    if (same.length > 1 && group) {
      news.push({
        key: `${kind}-all`,
        icon: group.icon,
        title: group.title(same.length),
        href: group.href,
        actionLabel: "Lihat",
      });
    }
  }
  return { actions, news };
}
