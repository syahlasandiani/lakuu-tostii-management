"use client";

import { useMemo, useState, useTransition } from "react";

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

// Koreksi Cek Stok oleh Super Admin. Kolom yang dikosongkan menghapus hitungan barang itu.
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
            ? "Cek Stok dikoreksi dan pemakaian dihitung ulang."
            : "Tidak ada perubahan.",
        });
      }
    });
  }

  return (
    <SectionCard
      title="Cek Stok"
      action={<p className="text-sm text-muted-foreground">{changes.length} barang diubah</p>}
    >
      <div
        className={cn("hidden h-[3.4375rem] rounded-lg bg-surface text-xs font-medium", countGrid)}
        aria-hidden
      >
        <span>Barang</span>
        <span>Seharusnya ada</span>
        <span>Sisa fisik</span>
        <span>Hasil</span>
      </div>
      <ul className="flex flex-col">
        {items.map((item) => (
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
          {pending ? "Menyimpan..." : "Simpan koreksi Cek Stok"}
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
