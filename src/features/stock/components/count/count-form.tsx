"use client";

import { useMemo, useState } from "react";
import {
  CalendarOff,
  ChevronDown,
  CircleCheck,
  PackageSearch,
  Search,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { NativeSelect } from "@/components/shared/native-select";
import { SectionCard } from "@/components/shared/section-card";
import { SwitchField } from "@/components/shared/switch-field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  emptyEntry,
  resolveEntry,
  type CountEntry,
} from "@/features/stock/components/count/count-fields";
import {
  countGrid,
  CountRow,
} from "@/features/stock/components/count/count-row";
import type { CountItem } from "@/features/stock/types";
import { cn } from "@/lib/utils";

// Status sesi cek stok harian (Bagian 10).
type SessionStatus = "in_progress" | "completed" | "no_change" | "holiday";

const statusMessage: Record<Exclude<SessionStatus, "in_progress">, string> = {
  completed: "Cek stok hari ini selesai.",
  no_change: "Cek stok hari ini selesai tanpa perubahan.",
  holiday: "Hari ini ditandai libur.",
};

const chipClass =
  "h-11 rounded-lg border bg-card px-fib-2 text-sm font-medium whitespace-nowrap shadow-xs transition-colors";

type CountFormProps = {
  items: CountItem[];
  warehouseName: string;
};

// TAHAP DESAIN: isian hanya disimpan di layar dan hilang saat halaman dimuat ulang.
export function CountForm({ items, warehouseName }: CountFormProps) {
  const [entries, setEntries] = useState<Record<string, CountEntry>>({});
  const [filledBy, setFilledBy] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  // Kode barang yang disembunyikan oleh "Sembunyikan yang sudah diisi". Dicatat saat sakelar dinyalakan,
  // supaya baris yang sedang diketik tidak hilang di tengah pengisian.
  const [hiddenCodes, setHiddenCodes] = useState<Set<string> | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<SessionStatus>("in_progress");
  const [confirm, setConfirm] = useState<"no_change" | "holiday" | null>(null);

  const results = useMemo(
    () =>
      new Map(
        items.map((item) => [
          item.code,
          resolveEntry(item, entries[item.code] ?? emptyEntry),
        ]),
      ),
    [items, entries],
  );
  const isReady = (code: string) => results.get(code)?.kind === "ready";
  const readyCount = items.filter((item) => isReady(item.code)).length;
  // Isian yang belum bisa disimpan: angka salah atau ambigu yang belum dipilih.
  const blockedCount = items.filter((item) => {
    const kind = results.get(item.code)?.kind;
    return kind === "invalid" || kind === "ambiguous";
  }).length;

  const categories = useMemo(
    () => [...new Set(items.map((item) => item.category))],
    [items],
  );

  const groups = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const visible = items.filter(
      (item) =>
        (category === "all" || item.category === category) &&
        !hiddenCodes?.has(item.code) &&
        (keyword === "" ||
          item.name.toLowerCase().includes(keyword) ||
          item.code.toLowerCase().includes(keyword)),
    );
    return categories
      .map((name) => ({
        name,
        items: visible.filter((item) => item.category === name),
      }))
      .filter((group) => group.items.length > 0);
  }, [items, categories, category, hiddenCodes, query]);

  const locked = status !== "in_progress";
  const getEntry = (code: string) => entries[code] ?? emptyEntry;
  const setEntry = (code: string, entry: CountEntry) =>
    setEntries((current) => ({ ...current, [code]: entry }));

  function handleFinish() {
    if (blockedCount > 0) return;
    if (readyCount === 0) setConfirm("no_change");
    else setStatus("completed");
  }

  function toggleGroup(name: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  return (
    <>
      <SectionCard
        title="Sisa fisik per barang"
        action={
          <p className="text-sm text-muted-foreground">
            {readyCount} dari {items.length} barang diisi
          </p>
        }
      >
        {/* Garis kemajuan */}
        <div
          role="progressbar"
          aria-label="Kemajuan cek stok"
          aria-valuemin={0}
          aria-valuemax={items.length}
          aria-valuenow={readyCount}
          className="-mt-fib-1 h-2 overflow-hidden rounded-full bg-surface"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{
              width: `${items.length === 0 ? 0 : (readyCount / items.length) * 100}%`,
            }}
          />
        </div>

        {locked ? (
          <div className="flex flex-col gap-fib-1 rounded-lg bg-emerald-50 p-fib-2 text-sm text-emerald-800 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-fib-1 font-medium">
              {status === "holiday" ? (
                <CalendarOff className="size-5 shrink-0" aria-hidden />
              ) : (
                <CircleCheck className="size-5 shrink-0" aria-hidden />
              )}
              {statusMessage[status]}
            </p>
            <Button
              variant="outline"
              className="h-9 px-fib-2"
              onClick={() => setStatus("in_progress")}
            >
              Ubah lagi
            </Button>
          </div>
        ) : null}

        <div className="grid gap-fib-2 md:grid-cols-[38.2fr_61.8fr]">
          <div className="flex flex-col gap-fib-1">
            <Label htmlFor="filled-by">Diisi oleh (opsional)</Label>
            <Input
              id="filled-by"
              value={filledBy}
              disabled={locked}
              onChange={(event) => setFilledBy(event.target.value)}
              placeholder="Nama karyawan"
              autoComplete="off"
              className="h-11"
            />
          </div>
          <div className="flex flex-col gap-fib-1">
            <Label htmlFor="count-search">Cari barang</Label>
            <div className="relative">
              <Input
                id="count-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Nama atau kode barang"
                className="h-11 pr-10"
              />
              <Search
                className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-fib-1 sm:flex-row sm:items-center sm:justify-between sm:gap-fib-2">
          {/* HP: kategori dalam satu pilihan, supaya tidak perlu digeser ke samping. */}
          <NativeSelect
            aria-label="Filter kategori"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            wrapperClassName="sm:hidden"
          >
            <option value="all">Semua kategori</option>
            {categories.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </NativeSelect>
          {/* Layar lebih lebar: tombol kategori berjajar. */}
          <div className="hidden flex-wrap gap-fib-1 sm:flex" role="group" aria-label="Filter kategori">
            {["all", ...categories].map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={category === name}
                onClick={() => setCategory(name)}
                className={cn(
                  chipClass,
                  category === name ? "border-primary text-primary" : "hover:bg-surface",
                )}
              >
                {name === "all" ? "Semua" : name}
              </button>
            ))}
          </div>
          <SwitchField
            label="Sembunyikan yang sudah diisi"
            checked={hiddenCodes !== null}
            onChange={(checked) =>
              setHiddenCodes(
                checked
                  ? new Set(items.filter((item) => isReady(item.code)).map((item) => item.code))
                  : null,
              )
            }
          />
        </div>

        {groups.length === 0 ? (
          <EmptyState
            plain
            icon={PackageSearch}
            title="Tidak ada barang yang cocok"
            description="Coba kata kunci atau filter lain."
          />
        ) : (
          <div className="flex flex-col gap-fib-2">
            {/* Judul kolom, hanya di laptop */}
            <div
              className={cn(
                "hidden h-[3.4375rem] rounded-lg bg-surface text-xs font-medium",
                countGrid,
              )}
              aria-hidden
            >
              <span>Barang</span>
              <span>Seharusnya ada</span>
              <span>Sisa fisik</span>
              <span>Hasil</span>
            </div>

            {groups.map((group) => {
              const open = !collapsed.has(group.name);
              const filled = group.items.filter((item) =>
                isReady(item.code),
              ).length;
              return (
                <section key={group.name} aria-label={group.name}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggleGroup(group.name)}
                    className="flex h-11 w-full items-center gap-fib-1 border-b text-left md:px-fib-2"
                  >
                    <ChevronDown
                      className={cn(
                        "size-4 text-muted-foreground transition-transform",
                        !open && "-rotate-90",
                      )}
                      aria-hidden
                    />
                    <span className="font-semibold">{group.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {filled} dari {group.items.length} diisi
                    </span>
                  </button>
                  {open ? (
                    <ul className="flex flex-col">
                      {group.items.map((item) => (
                        <CountRow
                          key={item.code}
                          item={item}
                          entry={getEntry(item.code)}
                          disabled={locked}
                          onChange={(entry) => setEntry(item.code, entry)}
                        />
                      ))}
                    </ul>
                  ) : null}
                </section>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Tombol aksi selalu terlihat: di atas navigasi bawah pada HP. */}
      {locked ? null : (
        <div className="sticky bottom-[5.25rem] z-20 flex flex-col gap-fib-1 rounded-xl bg-card p-fib-1 shadow-lg ring-1 ring-black/10 sm:flex-row sm:items-center sm:justify-between lg:bottom-fib-2">
          <p className="px-fib-1 text-xs text-muted-foreground">
            {blockedCount > 0
              ? `${blockedCount} isian perlu diperbaiki sebelum bisa selesai.`
              : "Isi hanya barang yang berubah. Batas pengisian pukul 23.00."}
          </p>
          <div className="grid grid-cols-[38.2fr_61.8fr] gap-fib-1 sm:flex">
            <Button
              variant="outline"
              className="h-11 px-fib-2"
              onClick={() => setConfirm("holiday")}
            >
              Hari ini libur
            </Button>
            <Button
              className="h-11 px-fib-3"
              disabled={blockedCount > 0}
              onClick={handleFinish}
            >
              Selesai
            </Button>
          </div>
        </div>
      )}

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "holiday"
                ? `Tandai ${warehouseName} libur hari ini?`
                : "Yakin tidak ada perubahan?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "holiday"
                ? "Hari libur tidak dihitung sebagai belum selesai. Isian yang sudah diketik tidak disimpan."
                : "Belum ada barang yang diisi. Semua stok dianggap sama dengan catatan sistem."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm === "holiday") setEntries({});
                if (confirm) setStatus(confirm);
              }}
            >
              {confirm === "holiday"
                ? "Ya, hari ini libur"
                : "Ya, tidak ada perubahan"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
