"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { PackageSearch } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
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
import {
  CountGroups,
  CountToolbar,
  groupCountItems,
} from "@/features/stock/components/count/count-list";
import { CountRow } from "@/features/stock/components/count/count-row";
import type { CountItem } from "@/features/stock/types";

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
    Object.fromEntries(items.map((item) => [item.code, { text: initialText(item) }])),
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [onlyFilled, setOnlyFilled] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const changes = useMemo(
    () =>
      items.flatMap((item) => {
        const entry = entries[item.code] ?? emptyEntry;
        if (entry.text.trim() === "") {
          return item.submitted === null ? [] : [{ item, physical: null as string | null }];
        }
        const result = resolveEntry(item, entry);
        if (result.kind !== "ready" || result.physical === item.submitted) return [];
        return [{ item, physical: result.text as string | null }];
      }),
    [items, entries],
  );
  const blocked = items.some((item) => {
    const kind = resolveEntry(item, entries[item.code] ?? emptyEntry).kind;
    return kind === "invalid";
  });
  // Pencarian dan saringan hanya untuk tampilan; isian barang yang tersembunyi tetap ikut disimpan.
  const categories = useMemo(() => [...new Set(items.map((item) => item.category))], [items]);
  const isFilled = (item: CountItem) => (entries[item.code]?.text ?? "").trim() !== "";
  const groups = groupCountItems(items, {
    query,
    category,
    hide: (item) => onlyFilled && !isFilled(item),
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
          physicalQuantity: physical,
        })),
      });
      if (!result.ok) setError(result.message);
      else {
        setReason("");
        toast.success(
          result.data.changed
            ? "Rekap stok dikoreksi dan barang terpakai dihitung ulang."
            : "Tidak ada perubahan.",
        );
      }
    });
  }

  return (
    <SectionCard
      title="Sisa di gudang per barang"
      action={<p className="text-sm text-muted-foreground">{items.length} barang terdaftar</p>}
    >
      <CountToolbar
        query={query}
        onQueryChange={setQuery}
        categories={categories}
        category={category}
        onCategoryChange={setCategory}
        toggle={{ label: "Hanya yang sudah diisi", checked: onlyFilled, onChange: setOnlyFilled }}
      />
      {groups.length === 0 ? (
        <EmptyState plain icon={PackageSearch} title="Tidak ada barang yang cocok" />
      ) : (
        <CountGroups
          groups={groups}
          isFilled={isFilled}
          renderRow={(item) => (
            <CountRow
              key={item.code}
              item={item}
              entry={entries[item.code] ?? emptyEntry}
              disabled={pending}
              onChange={(entry) => setEntries((current) => ({ ...current, [item.code]: entry }))}
            />
          )}
        />
      )}
      {/* Menempel di bawah layar, supaya simpan tidak perlu menggulir melewati semua barang. */}
      <div className="sticky bottom-fib-2 z-10 -mx-fib-1 flex flex-col gap-fib-2 rounded-xl border bg-card/95 p-fib-2 shadow-lg backdrop-blur sm:flex-row sm:items-end">
        <p className="text-sm text-muted-foreground sm:mr-auto sm:self-center">
          {changes.length === 0
            ? "Belum ada barang yang diubah."
            : `${changes.length} barang akan dikoreksi.`}
        </p>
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
      <FormError message={error} />
    </SectionCard>
  );
}
