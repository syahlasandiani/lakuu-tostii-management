"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { QuantityField } from "@/components/shared/quantity-field";
import { SectionCard } from "@/components/shared/section-card";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setOpeningStockAction } from "@/features/stock/actions";
import { formatDateKey } from "@/lib/format";
import { emptyQuantityEntry, resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";

type OpeningItem = { itemId: number; code: string; name: string; unit: string; category: string };

type OpeningStockFormProps = {
  warehouseId: number;
  warehouseName: string;
  items: OpeningItem[];
  today: string;
};

// Semua barang terdaftar wajib diisi hasil hitungnya, termasuk 0. Hanya bisa sekali per gudang.
export function OpeningStockForm({
  warehouseId,
  warehouseName,
  items,
  today,
}: OpeningStockFormProps) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [entries, setEntries] = useState<Record<number, QuantityEntry>>({});
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  // Teks jumlah yang sudah terbaca benar (spesifikasi 3.2), atau null.
  const valueOf = (item: OpeningItem) => {
    const result = resolveQuantityEntry(entries[item.itemId] ?? emptyQuantityEntry, {
      wholeOnly: item.unit === "pcs",
    });
    return result.kind === "ready" ? result.text : null;
  };
  const filled = items.filter((item) => valueOf(item) !== null).length;

  function fillEmptyWithZero() {
    setEntries((current) => {
      const next = { ...current };
      for (const item of items) {
        if (!next[item.itemId]?.text.trim()) next[item.itemId] = { text: "0" };
      }
      return next;
    });
  }

  function check() {
    if (date > today) return "Tanggal tidak boleh lebih dari hari ini.";
    const missing = items.find((item) => valueOf(item) === null);
    if (missing) {
      return missing.unit === "pcs"
        ? `${missing.name} belum diisi, atau berisi pecahan padahal satuannya pcs.`
        : `${missing.name} belum diisi atau angkanya belum jelas.`;
    }
    return null;
  }

  function submit() {
    setConfirming(false);
    startTransition(async () => {
      const result = await setOpeningStockAction({
        warehouseId,
        date,
        entries: items.map((item) => ({
          itemId: item.itemId,
          physicalQuantity: valueOf(item)!,
        })),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success(`Stok awal ${warehouseName} disimpan.`);
      router.push(`/super/stock?warehouse=${warehouseId}`);
    });
  }

  return (
    <>
      <SectionCard
        title="Hasil hitung semua barang"
        action={
          <p className="text-sm text-muted-foreground">
            {filled} dari {items.length} terisi
          </p>
        }
      >
        <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-end sm:justify-between">
          <Field label="Tanggal hitung" htmlFor="opening-date">
            <Input
              id="opening-date"
              type="date"
              value={date}
              max={today}
              onChange={(event) => setDate(event.target.value)}
              className="h-11 sm:w-48"
            />
          </Field>
          <Button variant="outline" className="h-11 px-fib-2" onClick={fillEmptyWithZero}>
            Isi 0 untuk yang kosong
          </Button>
        </div>
        <ul className="flex flex-col">
          {items.map((item) => (
            <li
              key={item.itemId}
              className="grid grid-cols-1 gap-fib-1 border-b py-fib-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-center sm:gap-fib-3"
            >
              <div className="flex min-w-0 flex-col leading-tight">
                <label htmlFor={`opening-${item.itemId}`} className="truncate font-medium">
                  {item.name}
                </label>
                <p className="text-xs text-muted-foreground">
                  {item.code} · {item.category}
                </p>
              </div>
              <QuantityField
                id={`opening-${item.itemId}`}
                label={`Sisa ${item.name}`}
                entry={entries[item.itemId] ?? emptyQuantityEntry}
                unit={item.unit}
                disabled={pending}
                onChange={(entry) =>
                  setEntries((current) => ({ ...current, [item.itemId]: entry }))
                }
              />
            </li>
          ))}
        </ul>
      </SectionCard>

      <FormError message={error} />

      <div className="sticky bottom-[5.25rem] z-20 flex flex-col gap-fib-1 rounded-xl bg-card p-fib-1 shadow-lg ring-1 ring-black/10 sm:flex-row sm:items-center sm:justify-between lg:bottom-fib-2">
        <p className="px-fib-1 text-xs text-muted-foreground">
          Stok awal hanya bisa diatur sekali. Sisa 0 tidak membuat catatan stok.
        </p>
        <Button
          className="h-11 px-fib-3"
          disabled={pending}
          onClick={() => {
            const problem = check();
            setError(problem);
            if (!problem) setConfirming(true);
          }}
        >
          {pending ? "Menyimpan..." : "Simpan stok awal"}
        </Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Simpan stok awal {warehouseName}?</AlertDialogTitle>
            <AlertDialogDescription>
              {items.length} barang per {formatDateKey(date)}. Setelah disimpan, stok awal tidak
              bisa diatur ulang; perubahan berikutnya lewat pembelian, pengiriman, dan rekap stok.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Periksa lagi</AlertDialogCancel>
            <Button onClick={submit}>Ya, simpan</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
