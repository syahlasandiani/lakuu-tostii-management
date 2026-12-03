"use client";

import { TriangleAlert } from "lucide-react";

import { Input } from "@/components/ui/input";
import type { CountItem } from "@/features/stock/types";
import { formatQuantity } from "@/lib/format";
import { parseQuantity, rewriteQuantity, roundQuantity } from "@/lib/quantity";
import { cn } from "@/lib/utils";

// Isian form cek stok: kolom sisa fisik, cara membacanya, dan umpan baliknya.

export type CountEntry = { text: string };

export const emptyEntry: CountEntry = { text: "" };

export type CountResult =
  | { kind: "empty" }
  | { kind: "invalid"; message: string }
  // physical untuk pratinjau; text dikirim ke server apa adanya.
  | { kind: "ready"; physical: number; text: string };

// Mengubah isian menjadi sisa di gudang dalam satuan barang, dengan aturan baca spesifikasi 3.2.
export function resolveEntry(item: CountItem, entry: CountEntry): CountResult {
  const parsed = parseQuantity(entry.text, { wholeOnly: item.wholeOnly });
  if (parsed.kind === "empty") return { kind: "empty" };
  if (parsed.kind === "invalid") return { kind: "invalid", message: parsed.message };
  return { kind: "ready", physical: parsed.value, text: parsed.text };
}

export type CountRowProps = {
  item: CountItem;
  entry: CountEntry;
  disabled: boolean;
  onChange: (entry: CountEntry) => void;
  // Opname Pusat: kolom terakhir berisi selisih (kurang, lebih, atau sesuai), bukan barang terpakai.
  difference?: boolean;
};

export const countInputId = (item: CountItem) => `count-${item.code}`;

// Kolom sisa fisik. Satuan tertulis di dalam kolom, tidak bisa diganti.
export function CountInput({
  item,
  entry,
  disabled,
  onChange,
  className,
}: CountRowProps & { className?: string }) {
  const invalid = resolveEntry(item, entry).kind === "invalid";

  return (
    <div className={cn("relative", className)}>
      <Input
        id={countInputId(item)}
        inputMode="decimal"
        autoComplete="off"
        value={entry.text}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={`${countInputId(item)}-unit`}
        onChange={(event) => onChange({ text: event.target.value })}
        onBlur={() => onChange({ text: rewriteQuantity(entry.text) })}
        className="h-11 pr-16 text-right"
      />
      <span
        id={`${countInputId(item)}-unit`}
        className="pointer-events-none absolute top-1/2 right-fib-2 -translate-y-1/2 text-sm text-muted-foreground"
      >
        {item.baseUnit}
      </span>
    </div>
  );
}

// Kolom Terpakai: tercatat dikurangi sisa yang diisi. Di HP berlabel karena tidak ada judul kolom.
// Sisa lebih banyak dari catatan ditandai kuning; angka salah tampil sebagai pesan galat.
export function CountFeedback({
  item,
  entry,
  difference = false,
}: Omit<CountRowProps, "disabled" | "onChange">) {
  const result = resolveEntry(item, entry);

  if (result.kind === "invalid") {
    return <p className="text-xs text-destructive">{result.message}</p>;
  }

  if (result.kind !== "ready") return null;

  const usage = roundQuantity(item.expected - result.physical);
  if (difference) {
    return usage === 0 ? (
      <p className="text-sm text-muted-foreground">Sesuai catatan</p>
    ) : (
      <p className="flex items-center gap-1.5 text-sm text-amber-700">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        {usage > 0 ? "Kurang" : "Lebih"} {formatQuantity(Math.abs(usage), item.baseUnit)}
      </p>
    );
  }
  if (usage < 0) {
    return (
      <p className="flex items-center gap-1.5 text-sm text-amber-700">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        Lebih {formatQuantity(-usage, item.baseUnit)} dari catatan
      </p>
    );
  }
  return (
    <p className="text-sm">
      <span className="text-muted-foreground md:hidden">Terpakai </span>
      {usage === 0 ? (
        <span className="text-muted-foreground">0 {item.baseUnit}</span>
      ) : (
        formatQuantity(usage, item.baseUnit)
      )}
    </p>
  );
}
