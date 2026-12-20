"use client";

import { useRef } from "react";
import { CalendarDays } from "lucide-react";

import { formatDateKey, weekdayOfKey } from "@/lib/format";
import { cn } from "@/lib/utils";

// Kolom tanggal di form, tulisannya sama dengan pemilih tanggal di atas halaman ("Jumat,
// 18 Desember 2026"), bukan format bawaan browser yang berbeda-beda. Diklik membuka kalender
// bawaan browser lewat kolom tanggal yang tidak terlihat.
export function DateField({
  id,
  value,
  onChange,
  min,
  max,
  disabled,
  className,
  ...aria
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return (
    <div className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => input.current?.showPicker()}
        {...aria}
        className="flex h-11 w-full items-center gap-fib-1 rounded-lg border border-input bg-card px-fib-2 text-left text-sm transition-colors outline-none hover:bg-surface focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
      >
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        {valid ? (
          `${weekdayOfKey(value)}, ${formatDateKey(value)}`
        ) : (
          <span className="text-muted-foreground">Pilih tanggal</span>
        )}
      </button>
      <input
        ref={input}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value}
        min={min}
        max={max}
        onChange={(event) => {
          if (event.target.value) onChange(event.target.value);
        }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
      />
    </div>
  );
}
