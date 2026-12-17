"use client";

import { useMemo, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { PackageSearch } from "lucide-react";

import { actionBarClass } from "@/components/shared/action-bar";
import { ButtonStatus } from "@/components/shared/button-status";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FieldError, invalidProps } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
import { LeaveGuard } from "@/components/shared/leave-guard";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { submitStocktakeAction } from "@/features/stock/actions";
import {
  countInputId,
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
import { formatQuantity } from "@/lib/format";
import { roundQuantity } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import { shortTextError } from "@/lib/reason";

// Opname Gudang Pusat oleh Super Admin. Boleh sebagian barang: yang tidak diisi tidak ikut
// dihitung. Kolom terakhir menunjukkan selisih dengan catatan sistem pada akhir tanggal itu.
// "Tinjau opname" membuka ringkasan selisih; catatan wajib bila ada selisih.
export function StocktakeForm({
  date,
  title,
  headerAction,
  items,
}: {
  date: string;
  title: string;
  headerAction?: React.ReactNode;
  items: CountItem[];
}) {
  const [entries, setEntries] = useState<Record<string, CountEntry>>({});
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [onlyFilled, setOnlyFilled] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  // Tombol simpan tetap aktif; catatan wajib yang belum diisi ditandai di kolomnya setelah ditekan.
  const [noteAttempted, setNoteAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filled = useMemo(
    () =>
      items.flatMap((item) => {
        const result = resolveEntry(item, entries[item.code] ?? emptyEntry);
        return result.kind === "ready"
          ? [{ item, physical: result.physical, text: result.text }]
          : [];
      }),
    [items, entries],
  );
  const differences = filled.filter(
    ({ item, physical }) => roundQuantity(physical - item.expected) !== 0,
  );
  const noteRequired = differences.length > 0;
  const noteError =
    noteAttempted && noteRequired
      ? shortTextError(note, "Tulis catatan penyebab selisih.", "Catatan")
      : undefined;
  const categories = useMemo(() => [...new Set(items.map((item) => item.category))], [items]);
  const isFilled = (item: CountItem) => (entries[item.code]?.text ?? "").trim() !== "";
  const dirty = Object.values(entries).some((entry) => entry.text.trim() !== "");
  const blockedCount = items.filter(
    (item) => resolveEntry(item, entries[item.code] ?? emptyEntry).kind === "invalid",
  ).length;
  const groups = groupCountItems(items, {
    query,
    category,
    hide: (item) => onlyFilled && !isFilled(item),
  });

  // Menampilkan isian salah pertama: saringan dilepas, kelompoknya dibuka, lalu difokus.
  function jumpToInvalid() {
    const target = groupCountItems(items, { query: "", category: "all", hide: () => false })
      .flatMap((group) => group.items)
      .find((item) => resolveEntry(item, entries[item.code] ?? emptyEntry).kind === "invalid");
    if (!target) return;
    flushSync(() => {
      setQuery("");
      setCategory("all");
      setOnlyFilled(false);
      setCollapsed((current) => {
        const next = new Set(current);
        next.delete(target.category);
        return next;
      });
    });
    const input = document.getElementById(countInputId(target));
    input?.scrollIntoView({ block: "center" });
    input?.focus({ preventScroll: true });
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await submitStocktakeAction({
        date,
        note: note.trim() || null,
        entries: filled.map(({ item, text }) => ({ itemId: item.itemId, physicalQuantity: text })),
      });
      if (!result.ok) setError(result.message);
      else {
        setSaved(true);
        setReviewing(false);
        toast.success(
          result.data.differences > 0
            ? `Opname tersimpan. ${result.data.differences} barang disesuaikan.`
            : "Opname tersimpan. Semua sesuai catatan.",
        );
      }
    });
  }

  return (
    <>
      <LeaveGuard when={dirty && !pending && !saved} title="Opname belum disimpan" />
      <SectionCard title={title} action={headerAction}>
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
            lastColumn="Selisih"
            collapsed={collapsed}
            onCollapsedChange={setCollapsed}
            renderRow={(item) => (
              <CountRow
                key={item.code}
                difference
                item={item}
                entry={entries[item.code] ?? emptyEntry}
                disabled={pending}
                onChange={(entry) => setEntries((current) => ({ ...current, [item.code]: entry }))}
              />
            )}
          />
        )}
      </SectionCard>

      <div className={cn(actionBarClass, "flex items-center justify-between gap-fib-2")}>
        {blockedCount > 0 ? (
          <button
            type="button"
            onClick={jumpToInvalid}
            className="rounded-sm text-sm font-medium text-destructive underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {blockedCount} isian perlu diperbaiki
          </button>
        ) : (
          <p className="text-sm text-muted-foreground">
            {filled.length === 0 ? (
              "Belum ada barang yang dihitung"
            ) : (
              <>
                <span className="font-semibold text-foreground">{filled.length} barang</span>{" "}
                dihitung
                {differences.length > 0 ? ` · ${differences.length} selisih` : ""}
              </>
            )}
          </p>
        )}
        <Button
          className="h-11 px-fib-3"
          disabled={pending || (blockedCount === 0 && filled.length === 0)}
          onClick={() => {
            if (blockedCount > 0) {
              jumpToInvalid();
              return;
            }
            setError(null);
            setReviewing(true);
          }}
        >
          Tinjau opname
        </Button>
      </div>

      <Dialog
        open={reviewing}
        onOpenChange={(open) => {
          if (pending) return;
          setReviewing(open);
          if (!open) setNoteAttempted(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg">Simpan opname?</DialogTitle>
            <DialogDescription>
              {filled.length} barang dihitung ·{" "}
              {differences.length === 0
                ? "semua sesuai catatan."
                : `${differences.length} barang berselisih dan akan disesuaikan.`}
            </DialogDescription>
          </DialogHeader>
          {differences.length > 0 ? (
            <ul className="flex max-h-64 flex-col divide-y overflow-y-auto rounded-lg border">
              {differences.map(({ item, physical }) => {
                const gap = roundQuantity(physical - item.expected);
                return (
                  <li
                    key={item.code}
                    className="flex items-center justify-between gap-fib-2 px-fib-2 py-fib-1 text-sm"
                  >
                    <span className="min-w-0 truncate font-medium">{item.name}</span>
                    <span className="shrink-0 whitespace-nowrap">
                      <span className="text-muted-foreground">
                        {formatQuantity(item.expected, item.baseUnit)}
                      </span>
                      <span className="px-1.5 text-muted-foreground" aria-label="menjadi">
                        →
                      </span>
                      <span className="font-semibold">
                        {formatQuantity(physical, item.baseUnit)}
                      </span>
                      <span className="pl-1.5 text-warning">
                        ({gap > 0 ? "+" : "−"}
                        {formatQuantity(Math.abs(gap), item.baseUnit)})
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <form
            className="flex flex-col gap-fib-3"
            onSubmit={(event) => {
              event.preventDefault();
              setNoteAttempted(true);
              if (noteRequired && note.trim().length < 3) {
                document.getElementById("stocktake-note")?.focus();
                return;
              }
              save();
            }}
          >
            <Field
              label="Catatan"
              htmlFor="stocktake-note"
              hint={noteRequired ? "Wajib diisi karena ada barang yang berselisih." : undefined}
            >
              <Input
                id="stocktake-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                autoComplete="off"
                autoFocus
                className="h-11"
                {...invalidProps(noteError, "stocktake-note")}
              />
              <FieldError id="stocktake-note" message={noteError} />
            </Field>
            <FormError message={error} />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11 px-fib-2"
                disabled={pending}
                onClick={() => setReviewing(false)}
              >
                Kembali
              </Button>
              <Button type="submit" className="h-11 px-fib-3" disabled={pending}>
                <ButtonStatus pending={pending}>Simpan opname</ButtonStatus>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
