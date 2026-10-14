"use client";

import { TriangleAlert } from "lucide-react";

import { Input } from "@/components/ui/input";
import { formatQuantity, formatUnit } from "@/lib/format";
import { resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";

type QuantityFieldProps = {
  id: string;
  entry: QuantityEntry;
  onChange: (entry: QuantityEntry) => void;
  unit: string;
  label: string;
  disabled?: boolean;
};

// Kolom jumlah dengan satuan di dalamnya. Menampilkan hasil baca, dan bertanya bila angkanya
// ambigu ("1.500" bisa 1,5 atau 1.500).
export function QuantityField({ id, entry, onChange, unit, label, disabled }: QuantityFieldProps) {
  const result = resolveQuantityEntry(entry);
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
          onChange={(event) => onChange({ text: event.target.value, reading: null })}
          className="h-11 pr-16"
        />
        <span className="pointer-events-none absolute top-1/2 right-fib-2 -translate-y-1/2 text-sm text-muted-foreground">
          {unitLabel}
        </span>
      </div>
      {result.kind === "invalid" ? (
        <p className="text-xs text-destructive">Angka tidak dikenali. Contoh: 2 atau 0,5.</p>
      ) : null}
      {result.kind === "ambiguous" ? (
        <div className="flex flex-wrap items-center gap-fib-1 rounded-lg bg-amber-50 p-fib-1 text-xs text-amber-800">
          <span className="flex items-center gap-1.5 font-medium">
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            Maksudnya?
          </span>
          {(["decimal", "thousands"] as const).map((reading) => (
            <button
              key={reading}
              type="button"
              onClick={() => onChange({ ...entry, reading })}
              className="h-9 rounded-md border border-amber-300 bg-card px-fib-2 font-medium transition-colors hover:bg-amber-100"
            >
              {formatQuantity(result[reading], unitLabel)}
            </button>
          ))}
        </div>
      ) : null}
      {result.kind === "ready" && entry.text.trim() !== String(result.value) ? (
        <p className="text-xs text-muted-foreground">
          Terbaca {formatQuantity(result.value, unitLabel)}
        </p>
      ) : null}
    </div>
  );
}
