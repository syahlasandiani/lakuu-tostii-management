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
};

// Kolom jumlah dengan satuan di dalamnya (spesifikasi 5.5). Pesan galat persis aturan 3.2; saat
// ditinggalkan, isinya ditulis ulang sesuai hasil bacaan ("0.5" menjadi "0,5").
export function QuantityField({ id, entry, onChange, unit, label, disabled }: QuantityFieldProps) {
  const result = resolveQuantityEntry(entry, { wholeOnly: unit === "pcs" });
  const unitLabel = formatUnit(unit);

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
          aria-invalid={result.kind === "invalid"}
          onChange={(event) => onChange({ text: event.target.value })}
          onBlur={() => onChange(rewriteQuantityEntry(entry))}
          className="h-11 pr-16 text-right tabular-nums"
        />
        <span className="pointer-events-none absolute top-1/2 right-fib-2 -translate-y-1/2 text-sm text-muted-foreground">
          {unitLabel}
        </span>
      </div>
      {result.kind === "invalid" ? (
        <p className="text-xs text-destructive">{result.message}</p>
      ) : null}
    </div>
  );
}
