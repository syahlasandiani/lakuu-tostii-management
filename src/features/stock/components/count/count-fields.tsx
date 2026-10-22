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
        placeholder="Sisa"
        value={entry.text}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={`${countInputId(item)}-unit`}
        onChange={(event) => onChange({ text: event.target.value })}
        onBlur={() => onChange({ text: rewriteQuantity(entry.text) })}
        className="h-11 pr-16 text-right tabular-nums"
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

// Pesan di bawah atau di samping isian: angka salah atau hasil bacanya.
export function CountFeedback({ item, entry }: Omit<CountRowProps, "disabled" | "onChange">) {
  const result = resolveEntry(item, entry);

  if (result.kind === "invalid") {
    return <p className="text-xs text-destructive">{result.message}</p>;
  }

  if (result.kind === "ready") {
    const usage = roundQuantity(item.expected - result.physical);
    return (
      <div className="flex flex-col gap-0.5 text-xs">
        <p>
          <span className="text-muted-foreground">Terbaca </span>
          <span className="font-medium">= {formatQuantity(result.physical, item.baseUnit)}</span>
        </p>
        {usage >= 0 ? (
          <p className="text-muted-foreground">
            {usage === 0
              ? "Tidak ada yang terpakai"
              : `Terpakai ${formatQuantity(usage, item.baseUnit)}`}
          </p>
        ) : (
          <p className="flex items-start gap-1.5 text-amber-700">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Lebih {formatQuantity(-usage, item.baseUnit)} dari catatan. Tetap disimpan dan ditandai
            untuk ditinjau Super Admin.
          </p>
        )}
      </div>
    );
  }

  return null;
}
