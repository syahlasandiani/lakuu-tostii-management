"use client";

import { TriangleAlert } from "lucide-react";

import { Input } from "@/components/ui/input";
import type { CountItem } from "@/features/stock/types";
import { formatQuantity } from "@/lib/format";
import { parseQuantity, rewriteQuantity, roundQuantity } from "@/lib/quantity";
import { isUnusualUsage } from "@/lib/usage-alert";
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
  // Rekap yang sudah terkirim: angka tetap terbaca penuh seperti teks, bukan kolom mati yang pudar.
  readOnly?: boolean;
  onChange: (entry: CountEntry) => void;
  // Opname Pusat: kolom terakhir berisi selisih (kurang, lebih, atau sesuai), bukan barang terpakai.
  difference?: boolean;
  // Koreksi Super Admin: pemakaian tidak biasa (aturan lonceng) ditandai di kolom Terpakai, supaya
  // "Periksa" dari lonceng langsung terlihat barangnya.
  usageHint?: boolean;
  // Koreksi Super Admin: angka kiriman karyawan untuk baris yang diubah ("semula 2 kg"), supaya
  // barang yang sudah dikoreksi terlihat di daftar dan angka aslinya tidak hilang dari layar.
  previous?: string;
  // Koreksi Super Admin: barang yang diisi tidak diberi latar dan centang (itu tanda untuk yang
  // mengisi), dan kolom kosong bertuliskan "Ikut catatan".
  review?: boolean;
};

// Barang yang perlu dicek Super Admin: sisa lebih banyak dari catatan, pemakaian tidak biasa, atau
// (opname Pusat) ada selisih. Aturannya sama dengan tanda kuning di kolom terakhir.
export function needsCheck(
  item: CountItem,
  entry: CountEntry,
  { difference = false, usageHint = false }: { difference?: boolean; usageHint?: boolean },
) {
  const result = resolveEntry(item, entry);
  if (result.kind !== "ready") return false;
  const usage = roundQuantity(item.expected - result.physical);
  if (difference) return usage !== 0;
  return usage < 0 || (usageHint && isUnusualUsage(usage, item.typicalUsage));
}

export const countInputId = (item: CountItem) => `count-${item.code}`;

// Kolom sisa fisik. Satuan tertulis di dalam kolom, tidak bisa diganti.
export function CountInput({
  item,
  entry,
  disabled,
  readOnly = false,
  onChange,
  previous,
  review = false,
  className,
}: CountRowProps & { className?: string }) {
  const invalid = resolveEntry(item, entry).kind === "invalid";
  const blank = entry.text.trim() === "";

  return (
    <div className={cn("relative", className)}>
      <Input
        id={countInputId(item)}
        inputMode="decimal"
        autoComplete="off"
        value={entry.text}
        disabled={disabled}
        readOnly={readOnly}
        // Terkunci dan kosong berarti sama dengan catatan: angka tercatat tampil samar.
        placeholder={
          readOnly ? String(item.expected).replace(".", ",") : review ? "Ikut catatan" : undefined
        }
        aria-invalid={invalid}
        aria-describedby={`${countInputId(item)}-unit ${countInputId(item)}-expected ${countInputId(item)}-feedback${previous ? ` ${countInputId(item)}-previous` : ""}`}
        onChange={(event) => onChange({ text: event.target.value })}
        onBlur={() => {
          if (!readOnly) onChange({ text: rewriteQuantity(entry.text) });
        }}
        className={cn(
          "h-11 pr-16 text-right read-only:border-transparent read-only:bg-transparent",
          review && blank && !readOnly && "pr-fib-2",
        )}
      />
      <span
        id={`${countInputId(item)}-unit`}
        className={cn(
          "pointer-events-none absolute top-1/2 right-fib-2 -translate-y-1/2 text-sm text-muted-foreground",
          // "Ikut catatan" tidak diikuti satuan.
          review && blank && !readOnly && "sr-only",
        )}
      >
        {item.baseUnit}
      </span>
    </div>
  );
}

// Kolom Terpakai: tercatat dikurangi sisa yang diisi. Kolom kosong berarti sama dengan catatan, jadi
// terpakai 0 tampil samar. Sisa lebih banyak dari catatan ditandai kuning; angka salah tampil sebagai galat.
export function CountFeedback({
  item,
  entry,
  difference = false,
  usageHint = false,
}: Omit<CountRowProps, "disabled" | "readOnly" | "onChange">) {
  const result = resolveEntry(item, entry);

  if (result.kind === "invalid") {
    return <p className="text-right text-xs text-destructive">{result.message}</p>;
  }

  if (result.kind === "empty") {
    return difference ? null : (
      <p className="text-right text-sm text-muted-foreground">
        <span className="sr-only">Terpakai </span>
        <span>0 {item.baseUnit}</span>
      </p>
    );
  }

  const usage = roundQuantity(item.expected - result.physical);
  if (difference) {
    return usage === 0 ? (
      <p className="text-right text-sm text-muted-foreground">Sesuai catatan</p>
    ) : (
      <p className="flex items-center justify-end gap-1.5 text-right text-sm text-warning">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        {usage > 0 ? "Kurang" : "Lebih"} {formatQuantity(Math.abs(usage), item.baseUnit)}
      </p>
    );
  }
  if (usage < 0) {
    return (
      <p className="flex items-center justify-end gap-1.5 text-right text-sm text-warning">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        Lebih {formatQuantity(-usage, item.baseUnit)} dari catatan
      </p>
    );
  }
  if (usageHint && isUnusualUsage(usage, item.typicalUsage)) {
    return (
      <p className="flex items-start justify-end gap-1.5 text-right text-sm text-warning">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          <span className="sr-only">Terpakai </span>
          {formatQuantity(usage, item.baseUnit)} · biasanya ±
          {formatQuantity(item.typicalUsage!, item.baseUnit)} per hari
        </span>
      </p>
    );
  }
  return (
    <p className={cn("text-right text-sm", usage === 0 && "text-muted-foreground")}>
      <span className="sr-only">Terpakai </span>
      <span>{usage === 0 ? `0 ${item.baseUnit}` : formatQuantity(usage, item.baseUnit)}</span>
    </p>
  );
}
