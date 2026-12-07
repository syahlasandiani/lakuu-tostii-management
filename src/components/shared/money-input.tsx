"use client";

import { Input } from "@/components/ui/input";
import { formatThousands } from "@/lib/format";
import { cn } from "@/lib/utils";

type MoneyInputProps = {
  id?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  // Bila diisi, nilai ikut terkirim bersama form (angka tanpa titik).
  name?: string;
};

// Kolom nominal rupiah. Hanya angka yang diterima, dan titik ribuan ditulis otomatis
// saat mengetik, sehingga "17.000" selalu berarti tujuh belas ribu (Bagian 5.7).
export function MoneyInput({ value, onChange, className, name, ...props }: MoneyInputProps) {
  return (
    <div className="relative">
      <span
        className="pointer-events-none absolute top-1/2 left-fib-2 -translate-y-1/2 text-sm text-muted-foreground"
        aria-hidden
      >
        Rp
      </span>
      <Input
        {...props}
        inputMode="numeric"
        autoComplete="off"
        placeholder="0"
        value={value === null ? "" : formatThousands(value)}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 12);
          onChange(digits === "" ? null : Number(digits));
        }}
        className={cn("h-11 pl-11 text-right", className)}
      />
      {name ? <input type="hidden" name={name} value={value ?? ""} /> : null}
    </div>
  );
}
