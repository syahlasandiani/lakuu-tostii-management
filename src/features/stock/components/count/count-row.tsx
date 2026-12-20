"use client";

import { useState } from "react";
import { Check } from "lucide-react";

import { ItemIcon } from "@/components/shared/item-icon";
import {
  CountFeedback,
  CountInput,
  countInputId,
  resolveEntry,
  type CountEntry,
  type CountRowProps,
} from "@/features/stock/components/count/count-fields";
import { formatQuantity } from "@/lib/format";
import { cn } from "@/lib/utils";

// Lebar kolom di laptop, dipakai bersama oleh baris judul dan baris barang.
export const countGrid =
  "md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_13rem_minmax(0,1.5fr)] md:items-center md:gap-fib-3 md:px-fib-2";

// Satu barang. Satu baris tabel empat kolom. Barang yang sudah terisi diberi
// latar krem dan tanda centang di ikonnya; centang memantul hanya bila baru saja diketik (bukan
// isian yang dipulihkan saat halaman dibuka).
export function CountRow(props: CountRowProps) {
  const { item, entry, previous, review = false } = props;
  // Latar krem dan centang menandai barang yang sudah diisi, hanya untuk yang mengisi.
  const ready = !review && resolveEntry(item, entry).kind === "ready";
  const expected = formatQuantity(item.expected, item.baseUnit);
  const [typed, setTyped] = useState(false);
  const onChange = (next: CountEntry) => {
    setTyped(true);
    props.onChange(next);
  };

  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-fib-2 gap-y-fib-1 border-b py-fib-2 transition-colors duration-200 ease-out last:border-0 md:py-fib-1",
        countGrid,
        previous ? "bg-warning-strong/12" : ready && "bg-cream",
      )}
    >
      <div className="flex min-w-0 items-center gap-fib-2">
        <span className="relative shrink-0">
          <ItemIcon category={item.category} />
          {ready ? (
            <span
              className={cn(
                "absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-success text-white ring-2",
                previous ? "ring-card" : "ring-cream",
                typed && "animate-pop",
              )}
              aria-hidden
            >
              <Check className="size-3" strokeWidth={3} />
            </span>
          ) : null}
        </span>
        <div className="flex min-w-0 flex-col leading-tight">
          <label htmlFor={countInputId(item)} className="font-medium break-words md:truncate">
            {item.name}
          </label>
          <p className="text-xs text-muted-foreground">{item.code}</p>
        </div>
      </div>
      <p id={`${countInputId(item)}-expected`} className="hidden text-right text-sm md:block">
        <span className="sr-only">Tercatat </span>
        {expected}
      </p>
      {previous ? (
        <div className="flex flex-col gap-1">
          <CountInput {...props} onChange={onChange} />
          <p id={`${countInputId(item)}-previous`} className="text-xs text-warning">
            {previous}
          </p>
        </div>
      ) : (
        <CountInput {...props} onChange={onChange} />
      )}
      <div
        id={`${countInputId(item)}-feedback`}
        className="col-span-2 min-w-0 empty:hidden md:col-span-1 md:empty:block"
      >
        <CountFeedback {...props} />
      </div>
    </li>
  );
}
