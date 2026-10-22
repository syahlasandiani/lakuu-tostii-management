"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, RotateCcw, Trash2, Warehouse } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SectionCard } from "@/components/shared/section-card";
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
import { formatDateKey, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import type { MasterItemDetail } from "@/server/services/master-queries";

type Dialog = "edit" | "price" | "warehouses" | "delete" | "activate" | null;

// Rincian satu barang (spesifikasi 5.3): semua tindakan untuk barang ini ada di sini sebagai tombol.
export function ItemDetail({ detail, today }: { detail: MasterItemDetail; today: string }) {
  const router = useRouter();
  const { item, categories, warehouses, stock } = detail;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const close = () => setDialog(null);
  const unit = formatUnit(item.unit);
  const remaining = stock.filter((row) => Number(row.quantity) !== 0);

  return (
    <>
      <Link
        href="/super/items"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Semua barang
      </Link>
      <PageHeader title={item.name} description={`${item.code} · ${item.category} · ${unit}`}>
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

      {notice ? (
        <p role="status" className="rounded-lg bg-emerald-50 p-fib-2 text-sm text-emerald-800">
          {notice}
        </p>
      ) : null}
      {item.status === "active" ? null : (
        <p className="rounded-lg bg-zinc-100 p-fib-2 text-sm text-zinc-800">
          Barang ini nonaktif: tidak bisa dipakai di pembelian, pengiriman, atau rekap stok baru.
          Riwayatnya tetap tersimpan.
        </p>
      )}

      <SectionCard
        title="Harga per satuan"
        action={
          <Button variant="outline" className="h-11 px-fib-2" onClick={() => setDialog("price")}>
            <Plus aria-hidden />
            Tambah harga baru
          </Button>
        }
      >
        {item.prices.length === 0 ? (
          <p className="rounded-lg border border-dashed p-fib-2 text-sm text-muted-foreground">
            Belum ada harga. Nilai stok dan bahan terpakai barang ini dihitung Rp0 sampai harga
            diisi.
          </p>
        ) : (
          <ul className="flex flex-col">
            {item.prices.map((price) => {
              const current = price.effectiveFrom === item.currentPrice?.effectiveFrom;
              return (
                <li
                  key={price.effectiveFrom}
                  className="flex flex-wrap items-center justify-between gap-fib-1 border-b py-fib-1 text-sm last:border-0"
                >
                  <span className="flex items-center gap-fib-1">
                    Berlaku mulai {formatDateKey(price.effectiveFrom)}
                    {current ? (
                      <span className="inline-flex h-6 items-center rounded-full bg-emerald-50 px-fib-1 text-xs font-medium text-emerald-700">
                        Berlaku
                      </span>
                    ) : price.effectiveFrom > today ? (
                      <span className="inline-flex h-6 items-center rounded-full bg-zinc-100 px-fib-1 text-xs font-medium text-zinc-700">
                        Akan datang
                      </span>
                    ) : null}
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatRupiah(Number(price.pricePerUnit))} / {unit}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Harga lama tidak diubah. Laporan sebelum tanggal berlaku tetap memakai harga lama.
        </p>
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
            Atur gudang dan stok minimum
          </Button>
        }
      >
        <ul className="flex flex-col">
          {stock.map((row) => {
            const status = getStockStatus(Number(row.quantity), Number(row.minStock ?? 0));
            return (
              <li
                key={row.warehouseId}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-fib-1 border-b py-fib-1 text-sm last:border-0 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_7rem]"
              >
                <span className="font-medium">{row.name}</span>
                {row.registered ? (
                  <>
                    <span className="tabular-nums sm:text-right">
                      Stok {formatQuantity(Number(row.quantity), unit)}
                    </span>
                    <span className="text-muted-foreground tabular-nums sm:text-right">
                      Minimum {formatQuantity(Number(row.minStock), unit)}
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
        <p className="text-xs text-muted-foreground">
          Barang yang terdaftar muncul di daftar stok dan rekap stok gudang itu. Stok di bawah
          minimum akan ditandai.
        </p>
      </SectionCard>

      <ItemFormDialog
        open={dialog === "edit"}
        item={item}
        categories={categories}
        warehouses={warehouses}
        today={today}
        onClose={close}
      />
      <PriceDialog item={dialog === "price" ? item : null} today={today} onClose={close} />
      <WarehousesDialog
        item={dialog === "warehouses" ? item : null}
        warehouses={warehouses}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && close()}
        title={`Hapus ${item.name}?`}
        description={[
          "Bila barang ini belum pernah dipakai, barang beserta harganya dihapus permanen. Bila sudah punya riwayat stok, barang dinonaktifkan dan disembunyikan dari daftar supaya riwayatnya tetap utuh.",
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
          if (result.data.outcome === "deleted") router.push("/super/items");
          else
            setNotice(
              `${item.name} sudah punya riwayat, jadi dinonaktifkan dan disembunyikan dari daftar.`,
            );
          return { ok: true, data: undefined };
        }}
      />
      <ConfirmDialog
        open={dialog === "activate"}
        onOpenChange={(open) => !open && close()}
        title={`Aktifkan kembali ${item.name}?`}
        description="Barang bisa dipakai lagi di pembelian, pengiriman, dan rekap stok."
        confirmLabel="Aktifkan"
        onConfirm={async () => {
          const result = await setItemActiveAction(item.id, true);
          if (result.ok) setNotice(null);
          return result;
        }}
      />
    </>
  );
}
