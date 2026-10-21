"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
import { SwitchField } from "@/components/shared/switch-field";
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
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [onlyFilled, setOnlyFilled] = useState(false);
  const keyword = query.trim().toLowerCase();
  // Penyaring hanya untuk tampilan; perubahan pada barang yang tersembunyi tetap ikut disimpan.
  const visible = items.filter(
    (item) =>
      (keyword === "" ||
        item.name.toLowerCase().includes(keyword) ||
        item.code.toLowerCase().includes(keyword)) &&
      (!onlyFilled || (entries[item.code]?.text ?? "").trim() !== ""),
  );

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
    setError(null);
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
      if (!result.ok) setError(result.message);
      else {
        setReason("");
        toast.success(
          result.data.changed
            ? "Cek Stok dikoreksi dan pemakaian dihitung ulang."
            : "Tidak ada perubahan.",
        );
      }
    });
  }

  return (
    <SectionCard
      title="Cek Stok"
      action={<p className="text-sm text-muted-foreground">{changes.length} barang diubah</p>}
    >
      <div className="flex flex-col gap-fib-1 sm:flex-row sm:items-center">
        <div className="relative sm:w-80">
          <Input
            type="search"
            aria-label="Cari barang"
            placeholder="Cari nama atau kode barang"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-11 pr-10"
          />
          <Search
            className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
        <SwitchField label="Hanya yang sudah diisi" checked={onlyFilled} onChange={setOnlyFilled} />
      </div>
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
        {visible.map((item) => (
          <CountRow
            key={item.code}
            item={item}
            entry={entries[item.code] ?? emptyEntry}
            disabled={pending}
            onChange={(entry) => setEntries((current) => ({ ...current, [item.code]: entry }))}
          />
        ))}
      </ul>
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tidak ada barang yang cocok.</p>
      ) : null}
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
      <FormError message={error} />
    </SectionCard>
  );
}
