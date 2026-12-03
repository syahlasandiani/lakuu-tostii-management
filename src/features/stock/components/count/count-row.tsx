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

// Satu barang. Laptop: satu baris tabel empat kolom. HP: nama di kiri dan kolom isian di kanan dalam
// satu baris; Terpakai atau pesan galat muncul di bawahnya setelah diisi. Barang yang sudah terisi diberi
// latar krem dan tanda centang di ikonnya; centang memantul hanya bila baru saja diketik (bukan
// isian yang dipulihkan saat halaman dibuka).
export function CountRow(props: CountRowProps) {
  const { item, entry } = props;
  const ready = resolveEntry(item, entry).kind === "ready";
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
        ready && "bg-cream max-md:-mx-fib-1 max-md:rounded-lg max-md:px-fib-1",
      )}
    >
      <div className="flex min-w-0 items-center gap-fib-2">
        <span className="relative shrink-0">
          <ItemIcon category={item.category} />
          {ready ? (
            <span
              className={cn(
                "absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-cream",
                typed && "animate-pop",
              )}
              aria-hidden
            >
              <Check className="size-3" strokeWidth={3} />
            </span>
          ) : null}
        </span>
        <div className="flex min-w-0 flex-col leading-tight">
          {/* HP: nama panjang turun baris (kolom sempit); laptop: dipotong satu baris. */}
          <label
            htmlFor={countInputId(item)}
            className="font-medium break-words max-md:line-clamp-2 md:truncate"
          >
            {item.name}
          </label>
          <p className="text-xs text-muted-foreground">
            {item.code}
            <span className="md:hidden"> · Tercatat {expected}</span>
          </p>
        </div>
      </div>
      <p className="hidden text-sm md:block">{expected}</p>
      <CountInput {...props} onChange={onChange} />
      <div className="col-span-2 min-w-0 empty:hidden md:col-span-1 md:empty:block">
        <CountFeedback {...props} />
      </div>
    </li>
  );
}
