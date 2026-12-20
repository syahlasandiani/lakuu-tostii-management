"use client";

import { useRef, useState } from "react";
import { CalendarDays } from "lucide-react";

import { formatDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";

// Saringan tanggal di dalam formulir (Riwayat Aktivitas): tombol berbentuk sama dengan kotak
// pilihan, yang membuka kalender browser seperti pemilih tanggal di halaman lain (DayPickerButton).
// Kolom tanggal tersembunyi membawa nilainya ke formulir; perubahannya memicu peristiwa change
// sehingga AutoSubmitForm langsung menerapkan saringan. Kosong berarti tanpa batas.
export function DateFilterField({
  name,
  placeholder,
  defaultValue,
  min,
  max,
  className,
}: {
  name: string;
  // Teks saat kosong, misalnya "Dari tanggal".
  placeholder: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue ?? "");

  return (
    <div className={cn("relative", className)}>
      <button
        type="button"
        aria-label={value ? `${placeholder}: ${formatDateKey(value)}` : placeholder}
        onClick={() => input.current?.showPicker()}
        className="flex h-11 w-full items-center gap-fib-1 rounded-lg border border-input bg-card px-fib-2 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className={cn("min-w-0 truncate", !value && "text-muted-foreground")}>
          {value ? formatDateKey(value) : placeholder}
        </span>
      </button>
      {/* Hanya kalendernya yang dipakai, muncul di bawah tombol. */}
      <input
        ref={input}
        type="date"
        name={name}
        tabIndex={-1}
        aria-hidden
        value={value}
        min={min}
        max={max}
        onChange={(event) => setValue(event.target.value)}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
      />
    </div>
  );
}
