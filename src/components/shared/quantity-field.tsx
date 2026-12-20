"use client";

import { Input } from "@/components/ui/input";
import { formatUnit } from "@/lib/format";
import {
  resolveQuantityEntry,
  rewriteQuantityEntry,
  type QuantityEntry,
} from "@/lib/quantity-entry";

type QuantityFieldProps = {
  id: string;
  entry: QuantityEntry;
  onChange: (entry: QuantityEntry) => void;
  unit: string;
  label: string;
  disabled?: boolean;
  // Galat dari form (misalnya jumlah masih kosong); galat cara baca angka tetap didahulukan.
  error?: string | null;
  // Keterangan kecil di bawah kolom (misalnya stok tersedia), tetap tampil di bawah galat.
  hint?: string | null;
};

// Kolom jumlah dengan satuan di dalamnya (spesifikasi 5.5). Pesan galat persis aturan 3.2; saat
// ditinggalkan, isinya ditulis ulang sesuai hasil bacaan ("0.5" menjadi "0,5").
export function QuantityField({
  id,
  entry,
  onChange,
  unit,
  label,
  disabled,
  error,
  hint,
}: QuantityFieldProps) {
  const result = resolveQuantityEntry(entry, { wholeOnly: unit === "pcs" });
  const unitLabel = formatUnit(unit);
  const message = result.kind === "invalid" ? result.message : (error ?? null);
  const describedBy =
    [message !== null ? `${id}-error` : null, hint ? `${id}-hint` : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        <Input
          id={id}
          aria-label={label}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={entry.text}
          disabled={disabled}
          aria-invalid={message !== null}
          aria-describedby={describedBy}
          onChange={(event) => onChange({ text: event.target.value })}
          onBlur={() => onChange(rewriteQuantityEntry(entry))}
          className="h-11 pr-16 text-right"
        />
        <span className="pointer-events-none absolute top-1/2 right-fib-2 -translate-y-1/2 text-sm text-muted-foreground">
          {unitLabel}
        </span>
      </div>
      {message !== null ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {message}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
