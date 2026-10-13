"use client";

import { ItemIcon } from "@/components/shared/item-icon";
import {
  CountFeedback,
  CountInput,
  countInputId,
  resolveEntry,
  type CountRowProps,
} from "@/features/stock/components/count/count-fields";
import { formatQuantity } from "@/lib/format";
import { cn } from "@/lib/utils";

// Lebar kolom di laptop, dipakai bersama oleh baris judul dan baris barang.
export const countGrid =
  "md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_19rem_minmax(0,1.5fr)] md:items-center md:gap-fib-3 md:px-fib-2";

// Satu barang. Laptop: satu baris tabel empat kolom. HP: bertumpuk.
export function CountRow(props: CountRowProps) {
  const { item, entry } = props;
  const ready = resolveEntry(item, entry).kind === "ready";
  const expected = formatQuantity(item.expected, item.baseUnit);

  return (
    <li
      className={cn(
        "flex flex-col gap-fib-2 border-b py-fib-2 transition-colors last:border-0 md:py-fib-1",
        countGrid,
        ready && "bg-cream max-md:-mx-fib-1 max-md:rounded-lg max-md:px-fib-1",
      )}
    >
      <div className="flex min-w-0 items-center gap-fib-2">
        <ItemIcon category={item.category} />
        <div className="flex min-w-0 flex-col leading-tight">
          <label htmlFor={countInputId(item)} className="truncate font-medium">
            {item.name}
          </label>
          <p className="text-xs text-muted-foreground">{item.code}</p>
          <p className="text-xs text-muted-foreground md:hidden">
            Seharusnya ada {expected}
          </p>
        </div>
      </div>
      <p className="hidden text-sm md:block">{expected}</p>
      <CountInput {...props} />
      <div className="min-w-0 empty:hidden md:empty:block">
        <CountFeedback {...props} />
      </div>
    </li>
  );
}
