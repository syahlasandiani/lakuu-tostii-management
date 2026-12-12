import {
  Activity,
  Ban,
  CalendarClock,
  CalendarX,
  ClipboardCheck,
  PackagePlus,
  PackageX,
  ShoppingCart,
  TrendingUp,
  Truck,
  type LucideIcon,
} from "lucide-react";

import { formatDateKey, formatMonth, formatQuantity, formatUnit } from "@/lib/format";
import { formatIncrease } from "@/lib/price-alert";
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

// Kabar untuk admin outlet (permintaan ditolak, kiriman dibatalkan): tidak menuntut tindakan, jadi
// tidak ikut angka lonceng dan tampil terpisah di bawahnya.
const NEWS_KINDS: AttentionItem["kind"][] = ["request_rejected", "shipment_cancelled"];

// Isi lonceng: hal yang perlu ditindaklanjuti (dihitung di angka lonceng) dan kabar. Kabar sejenis
// yang lebih dari satu digabung jadi satu baris menuju daftarnya, supaya lonceng tidak memanjang.
export function toBellItems(items: AttentionItem[]): { actions: ActionItem[]; news: ActionItem[] } {
  const actions = items.filter((item) => !NEWS_KINDS.includes(item.kind)).map(toActionItem);
  const rejected = items.filter((item) => item.kind === "request_rejected");
  const cancelled = items.filter((item) => item.kind === "shipment_cancelled");
  const news: ActionItem[] = [];
  if (rejected.length === 1) news.push(toActionItem(rejected[0]));
  if (rejected.length > 1) {
    news.push({
      key: "rejected-all",
      icon: Ban,
      title: `${rejected.length} permintaan ditolak`,
      href: "/outlet/requests",
      actionLabel: "Lihat",
    });
  }
  if (cancelled.length === 1) news.push(toActionItem(cancelled[0]));
  if (cancelled.length > 1) {
    news.push({
      key: "cancelled-all",
      icon: Ban,
      title: `${cancelled.length} kiriman dibatalkan`,
      href: "/outlet/shipments",
      actionLabel: "Lihat",
    });
  }
  return { actions, news };
}
