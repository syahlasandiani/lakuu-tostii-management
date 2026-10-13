"use client";

import { TriangleAlert } from "lucide-react";

import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import type { CountItem } from "@/features/stock/types";
import { formatQuantity } from "@/lib/format";
import { parseQuantity, roundQuantity } from "@/lib/quantity";
import { cn } from "@/lib/utils";

// Isian form cek stok: kolom sisa fisik, cara membacanya, dan umpan baliknya.

export type CountEntry = {
  text: string;
  // -1 = satuan dasar; selain itu indeks kemasan.
  packagingIndex: number;
  // Pilihan pengguna saat angkanya ambigu ("1.500").
  reading: "decimal" | "thousands" | null;
};

export const emptyEntry: CountEntry = { text: "", packagingIndex: -1, reading: null };

export type CountResult =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "ambiguous"; decimal: number; thousands: number }
  | { kind: "ready"; physical: number };

// Mengubah isian menjadi sisa fisik dalam satuan dasar.
export function resolveEntry(item: CountItem, entry: CountEntry): CountResult {
  const parsed = parseQuantity(entry.text);
  if (parsed.kind === "empty") return { kind: "empty" };
  if (parsed.kind === "invalid") return { kind: "invalid" };

  const multiplier =
    entry.packagingIndex === -1
      ? 1
      : item.packagings[entry.packagingIndex].baseQuantity;
  const decimal = roundQuantity(parsed.value * multiplier);
  const thousands = roundQuantity(parsed.thousandsValue * multiplier);

  if (parsed.ambiguous && entry.reading === null) {
    return { kind: "ambiguous", decimal, thousands };
  }
  return {
    kind: "ready",
    physical: parsed.ambiguous && entry.reading === "thousands" ? thousands : decimal,
  };
}

export type CountRowProps = {
  item: CountItem;
  entry: CountEntry;
  disabled: boolean;
  onChange: (entry: CountEntry) => void;
};

export const countInputId = (item: CountItem) => `count-${item.code}`;

// Kolom sisa fisik dan pilihan satuan. Satuan dipilih, bukan diketik (Bagian 5.9).
export function CountInput({
  item,
  entry,
  disabled,
  onChange,
  className,
}: CountRowProps & { className?: string }) {
  const invalid = resolveEntry(item, entry).kind === "invalid";

  return (
    <div className={cn("flex gap-fib-1", className)}>
      <Input
        id={countInputId(item)}
        inputMode="decimal"
        autoComplete="off"
        placeholder="Sisa"
        value={entry.text}
        disabled={disabled}
        aria-invalid={invalid}
        onChange={(event) =>
          onChange({ ...entry, text: event.target.value, reading: null })
        }
        className="h-11 min-w-0 flex-1"
      />
      <NativeSelect
        aria-label={`Satuan untuk ${item.name}`}
        value={entry.packagingIndex}
        disabled={disabled}
        onChange={(event) =>
          onChange({
            ...entry,
            packagingIndex: Number(event.target.value),
            reading: null,
          })
        }
        // Lebar tetap supaya kolom isian dan satuan rata di semua baris.
        wrapperClassName="w-[8.5rem] shrink-0"
      >
        <option value={-1}>{item.baseUnit}</option>
        {item.packagings.map((packaging, index) => (
          <option key={packaging.name} value={index}>
            {packaging.name}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

// Pesan di bawah atau di samping isian: angka salah, angka ambigu, atau hasil bacanya.
export function CountFeedback({ item, entry, onChange }: Omit<CountRowProps, "disabled">) {
  const result = resolveEntry(item, entry);

  if (result.kind === "invalid") {
    return (
      <p className="text-xs text-destructive">
        Angka tidak dikenali. Contoh yang benar: 2 atau 0,5.
      </p>
    );
  }

  if (result.kind === "ambiguous") {
    return (
      <div className="flex flex-wrap items-center gap-fib-1 rounded-lg bg-amber-50 p-fib-1 text-xs text-amber-800">
        <p className="flex items-center gap-1.5 font-medium">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          Maksudnya yang mana?
        </p>
        {(["decimal", "thousands"] as const).map((reading) => (
          <button
            key={reading}
            type="button"
            onClick={() => onChange({ ...entry, reading })}
            className="h-9 rounded-md border border-amber-300 bg-card px-fib-2 font-medium transition-colors hover:bg-amber-100"
          >
            {formatQuantity(result[reading], item.baseUnit)}
          </button>
        ))}
      </div>
    );
  }

  if (result.kind === "ready") {
    const usage = roundQuantity(item.expected - result.physical);
    return (
      <div className="flex flex-col gap-0.5 text-xs">
        <p>
          <span className="text-muted-foreground">Terbaca </span>
          <span className="font-medium">
            = {formatQuantity(result.physical, item.baseUnit)}
          </span>
        </p>
        {usage >= 0 ? (
          <p className="text-muted-foreground">
            {usage === 0
              ? "Tidak ada pemakaian"
              : `Pemakaian ${formatQuantity(usage, item.baseUnit)}`}
          </p>
        ) : (
          <p className="flex items-start gap-1.5 text-amber-700">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Lebih {formatQuantity(-usage, item.baseUnit)} dari catatan. Tetap
            disimpan dan ditandai untuk ditinjau Super Admin.
          </p>
        )}
      </div>
    );
  }

  return null;
}
