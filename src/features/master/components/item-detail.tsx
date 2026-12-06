"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, RotateCcw, Trash2, Warehouse } from "lucide-react";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { deleteItemAction, setItemActiveAction } from "@/features/master/actions";
import {
  ItemFormDialog,
  ItemStatusBadge,
  PriceDialog,
  WarehousesDialog,
} from "@/features/master/components/items-view";
import { StockStatusBadge } from "@/features/stock/components/stock-status-badge";
import { getStockStatus } from "@/features/stock/lib/stock-status";
import { formatDateKey, formatPrice, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import type { MasterItemDetail } from "@/server/services/master-queries";

type Dialog = "edit" | "price" | "warehouses" | "delete" | "activate" | null;

// Rincian satu barang (spesifikasi 5.3): semua tindakan untuk barang ini ada di sini sebagai tombol.
export function ItemDetail({ detail, today }: { detail: MasterItemDetail; today: string }) {
  const router = useRouter();
  const { item, categories, warehouses, stock, priceHistory, suggestions } = detail;
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const unit = formatUnit(item.unit);
  const remaining = stock.filter((row) => Number(row.quantity) !== 0);

  return (
    <>
      <BackLink href="/super/items">Semua barang</BackLink>
      <PageHeader
        title={item.name}
        description={`${item.code} · ${item.category} · ${unit}${item.requiresExpiry ? " · wajib tanggal kedaluwarsa" : ""}`}
      >
        <ItemStatusBadge status={item.status} />
        <Button variant="outline" className="h-11 px-fib-2" onClick={() => setDialog("edit")}>
          <Pencil aria-hidden />
          Ubah data
        </Button>
        {item.status === "active" ? (
          <Button
            variant="outline"
            className="h-11 px-fib-2 text-destructive hover:text-destructive"
            onClick={() => setDialog("delete")}
          >
            <Trash2 aria-hidden />
            Hapus barang
          </Button>
        ) : (
          <Button variant="outline" className="h-11 px-fib-2" onClick={() => setDialog("activate")}>
            <RotateCcw aria-hidden />
            Aktifkan kembali
          </Button>
        )}
      </PageHeader>

      {item.status === "active" ? null : (
        <p className="rounded-lg bg-zinc-100 p-fib-2 text-sm text-zinc-800">Barang ini nonaktif.</p>
      )}

      <SectionCard title="Harga pembelian">
        {priceHistory.length === 0 ? (
          <p className="rounded-lg border border-dashed p-fib-2 text-sm text-muted-foreground">
            Belum ada pembelian berharga.
          </p>
        ) : (
          <ul className="flex flex-col">
            {priceHistory.map((row, index) => (
              <li
                key={`${row.purchaseId}-${index}`}
                className="flex flex-wrap items-center justify-between gap-fib-1 border-b py-fib-1 text-sm last:border-0"
              >
                <Link
                  href={`/super/stock/purchases/${row.purchaseId}`}
                  className="flex min-w-0 flex-col leading-tight transition-colors hover:text-primary"
                >
                  <span className="flex items-center gap-fib-1">
                    {formatDateKey(row.date)}
                    {index === 0 && item.currentPrice?.source === "purchase" ? (
                      <StatusBadge tone="done" label="Berlaku" />
                    ) : null}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {row.store ?? "Tempat beli tidak diisi"} ·{" "}
                    {formatQuantity(Number(row.quantity), unit)} ·{" "}
                    {formatRupiah(Number(row.lineTotal))}
                    {row.expiresOn ? ` · Kedaluwarsa ${formatDateKey(row.expiresOn)}` : ""}
                  </span>
                </Link>
                <span className="font-medium">
                  {formatPrice(Number(row.unitPrice))} / {unit}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title="Harga master"
        action={
          <Button variant="outline" className="h-11 px-fib-2" onClick={() => setDialog("price")}>
            <Plus aria-hidden />
            Tambah harga baru
          </Button>
        }
      >
        {item.prices.length === 0 ? (
          <p className="rounded-lg border border-dashed p-fib-2 text-sm text-muted-foreground">
            Belum ada harga master.
          </p>
        ) : (
          <ul className="flex flex-col">
            {item.prices.map((price) => {
              const current =
                item.currentPrice?.source === "master" &&
                price.effectiveFrom === item.currentPrice.effectiveFrom;
              return (
                <li
                  key={price.effectiveFrom}
                  className="flex flex-wrap items-center justify-between gap-fib-1 border-b py-fib-1 text-sm last:border-0"
                >
                  <span className="flex items-center gap-fib-1">
                    Berlaku mulai {formatDateKey(price.effectiveFrom)}
                    {/* Pil bertitik yang sama dengan status lain di aplikasi. */}
                    {current ? (
                      <StatusBadge tone="done" label="Berlaku" />
                    ) : price.effectiveFrom > today ? (
                      <StatusBadge tone="idle" label="Akan datang" />
                    ) : null}
                  </span>
                  <span className="font-medium">
                    {formatRupiah(Number(price.pricePerUnit))} / {unit}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title="Gudang"
        action={
          <Button
            variant="outline"
            className="h-11 px-fib-2"
            onClick={() => setDialog("warehouses")}
          >
            <Warehouse aria-hidden />
            Atur gudang, minimum, dan target
          </Button>
        }
      >
        <ul className="flex flex-col">
          {stock.map((row) => {
            const status = getStockStatus(Number(row.quantity), Number(row.minStock ?? 0));
            return (
              <li
                key={row.warehouseId}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-fib-1 border-b py-fib-1 text-sm last:border-0 sm:grid-cols-[minmax(0,1fr)_9rem_14rem_7rem]"
              >
                <span className="font-medium">{row.name}</span>
                {row.registered ? (
                  <>
                    <span className="sm:text-right">
                      Stok {formatQuantity(Number(row.quantity), unit)}
                    </span>
                    <span className="text-muted-foreground sm:text-right">
                      {Number(row.minStock) > 0
                        ? `Minimum ${formatQuantity(Number(row.minStock), unit)}`
                        : "Minimum belum diatur"}
                      {row.targetStock !== null
                        ? ` · ${row.central ? "maks." : "target"} ${formatQuantity(Number(row.targetStock), unit)}`
                        : ""}
                    </span>
                    <span className="sm:justify-self-end">
                      <StockStatusBadge status={status} />
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground sm:col-span-3 sm:text-right">
                    Belum terdaftar
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </SectionCard>

      {/* key: isian kembali ke data tersimpan setiap kali jendela dibuka. */}
      <ItemFormDialog
        key={dialog === "edit" ? "edit-open" : "edit-closed"}
        open={dialog === "edit"}
        item={item}
        categories={categories}
        onClose={close}
      />
      <PriceDialog item={dialog === "price" ? item : null} today={today} onClose={close} />
      <WarehousesDialog
        item={dialog === "warehouses" ? item : null}
        warehouses={warehouses}
        suggestions={suggestions}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && close()}
        title={`Hapus ${item.name}?`}
        description={[
          "Barang yang punya riwayat stok dinonaktifkan, bukan dihapus.",
          remaining.length > 0
            ? `Masih ada stok di ${remaining
                .map((row) => `${row.name} (${formatQuantity(Number(row.quantity), unit)})`)
                .join(", ")}.`
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel="Hapus"
        destructive
        onConfirm={async () => {
          const result = await deleteItemAction(item.id);
          if (!result.ok) return result;
          if (result.data.outcome === "deleted") {
            toast.success(`${item.name} dihapus.`);
            router.push("/super/items");
          } else {
            toast.success(`${item.name} dinonaktifkan.`);
          }
          return { ok: true, data: undefined };
        }}
      />
      <ConfirmDialog
        open={dialog === "activate"}
        onOpenChange={(open) => !open && close()}
        title={`Aktifkan kembali ${item.name}?`}
        confirmLabel="Aktifkan"
        onConfirm={async () => {
          const result = await setItemActiveAction(item.id, true);
          if (result.ok) toast.success(`${item.name} diaktifkan kembali.`);
          return result;
        }}
      />
    </>
  );
}
