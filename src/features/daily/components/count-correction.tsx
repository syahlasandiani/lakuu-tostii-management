"use client";

import { useMemo, useState, useTransition } from "react";
import { Search } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { correctCountAction } from "@/features/stock/actions";
import {
  emptyEntry,
  resolveEntry,
  type CountEntry,
} from "@/features/stock/components/count/count-fields";
import { countGrid, CountRow } from "@/features/stock/components/count/count-row";
import type { CountItem } from "@/features/stock/types";
import { cn } from "@/lib/utils";

const initialText = (item: CountItem) =>
  item.submitted === null ? "" : String(item.submitted).replace(".", ",");

// Koreksi rekap stok oleh Super Admin. Kolom yang dikosongkan menghapus isian barang itu.
// Hanya baris yang berubah yang dikirim; alasan wajib.
export function CountCorrection({
  warehouseId,
  date,
  items,
}: {
  warehouseId: number;
  date: string;
  items: CountItem[];
}) {
  const [entries, setEntries] = useState<Record<string, CountEntry>>(() =>
    Object.fromEntries(
      items.map((item) => [item.code, { text: initialText(item), reading: null }]),
    ),
  );
  const [query, setQuery] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const changes = useMemo(
    () =>
      items.flatMap((item) => {
        const entry = entries[item.code] ?? emptyEntry;
        if (entry.text.trim() === "") {
          return item.submitted === null ? [] : [{ item, physical: null as number | null }];
        }
        const result = resolveEntry(item, entry);
        if (result.kind !== "ready" || result.physical === item.submitted) return [];
        return [{ item, physical: result.physical as number | null }];
      }),
    [items, entries],
  );
  const blocked = items.some((item) => {
    const kind = resolveEntry(item, entries[item.code] ?? emptyEntry).kind;
    return kind === "invalid" || kind === "ambiguous" || kind === "fractional";
  });
  // Pencarian hanya menyaring tampilan; isian barang yang tersembunyi tetap ikut disimpan.
  const keyword = query.trim().toLowerCase();
  const shown = keyword
    ? items.filter(
        (item) =>
          item.name.toLowerCase().includes(keyword) || item.code.toLowerCase().includes(keyword),
      )
    : items;

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await correctCountAction({
        warehouseId,
        date,
        reason,
        entries: changes.map(({ item, physical }) => ({
          itemId: item.itemId,
          physicalQuantity: physical === null ? null : String(physical),
        })),
      });
      if (!result.ok) setMessage({ ok: false, text: result.message });
      else {
        setReason("");
        setMessage({
          ok: true,
          text: result.data.changed
            ? "Rekap stok dikoreksi dan barang terpakai dihitung ulang."
            : "Tidak ada perubahan.",
        });
      }
    });
  }

  return (
    <SectionCard
      title="Rekap stok"
      action={<p className="text-sm text-muted-foreground">{changes.length} barang diubah</p>}
    >
      <div className="relative min-w-0 lg:max-w-80">
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari barang"
          aria-label="Cari barang"
          className="h-11 pr-10"
        />
        <Search
          className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      </div>
      <div
        className={cn("hidden h-[3.4375rem] rounded-lg bg-surface text-xs font-medium", countGrid)}
        aria-hidden
      >
        <span>Barang</span>
        <span>Tercatat</span>
        <span>Sisa di gudang</span>
        <span>Hasil</span>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tidak ada barang yang cocok.</p>
      ) : null}
      <ul className="flex flex-col">
        {shown.map((item) => (
          <CountRow
            key={item.code}
            item={item}
            entry={entries[item.code] ?? emptyEntry}
            disabled={pending}
            onChange={(entry) => setEntries((current) => ({ ...current, [item.code]: entry }))}
          />
        ))}
      </ul>
      <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-end">
        <Field label="Alasan koreksi" htmlFor="correct-count-reason">
          <Input
            id="correct-count-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Contoh: salah hitung gula"
            autoComplete="off"
            className="h-11 sm:w-80"
          />
        </Field>
        <Button
          className="h-11 px-fib-3"
          disabled={pending || blocked || changes.length === 0 || reason.trim().length < 3}
          onClick={save}
        >
          {pending ? "Menyimpan..." : "Simpan koreksi"}
        </Button>
      </div>
      {message?.ok ? (
        <p role="status" className="text-sm text-emerald-700">
          {message.text}
        </p>
      ) : (
        <FormError message={message?.text} />
      )}
    </SectionCard>
  );
}
