"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Info, Search } from "lucide-react";

import { actionBarClass } from "@/components/shared/action-bar";
import { DateField } from "@/components/shared/date-field";
import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { LeaveGuard } from "@/components/shared/leave-guard";
import { QuantityField } from "@/components/shared/quantity-field";
import { SectionCard } from "@/components/shared/section-card";
import { Select } from "@/components/shared/select";
import { SwitchField } from "@/components/shared/switch-field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setOpeningStockAction } from "@/features/stock/actions";
import { formatDateKey } from "@/lib/format";
import { emptyQuantityEntry, resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import { ButtonStatus } from "@/components/shared/button-status";
import { cn } from "@/lib/utils";

type OpeningItem = { itemId: number; code: string; name: string; unit: string; category: string };

type OpeningStockFormProps = {
  warehouseId: number;
  warehouseName: string;
  items: OpeningItem[];
  today: string;
  // Tanggal hitung terakhir yang boleh: hari ini, atau tanggal mutasi pertama bila gudang sudah
  // punya catatan stok (misalnya pembelian Pusat yang dicatat sebelum stok awal).
  latest: string;
};

type Sort = "name" | "code" | "category";
type Draft = { date: string; entries: Record<number, QuantityEntry> };

const draftKey = (warehouseId: number) => `stok-awal-draft-${warehouseId}`;

// Draf disimpan di browser supaya isian tidak hilang saat pindah gudang atau halaman tertutup.
// Penyimpanan bisa tidak tersedia (mode privat), jadi semua akses dibungkus try/catch.
function readDraft(warehouseId: number): Draft | null {
  try {
    const raw = window.localStorage.getItem(draftKey(warehouseId));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function writeDraft(warehouseId: number, draft: Draft | null) {
  try {
    if (draft) window.localStorage.setItem(draftKey(warehouseId), JSON.stringify(draft));
    else window.localStorage.removeItem(draftKey(warehouseId));
  } catch {
    // Tanpa penyimpanan browser, isian tetap bisa disimpan seperti biasa.
  }
}

const subscribeNothing = () => () => {};

// Draf hanya bisa dibaca di browser. Formulir menunggu sampai halaman terbuka di browser, lalu
// memulai dari draf itu, supaya isi awal server dan browser tidak berbeda.
export function OpeningStockForm(props: OpeningStockFormProps) {
  const inBrowser = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  if (!inBrowser) return <div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />;
  return <OpeningStockFormBody {...props} draft={readDraft(props.warehouseId)} />;
}

// Stok awal satu gudang, hanya sekali. Kolom yang dikosongkan dihitung 0, jadi cukup isi barang
// yang ada sisanya.
function OpeningStockFormBody({
  warehouseId,
  warehouseName,
  items,
  today,
  latest,
  draft,
}: OpeningStockFormProps & { draft: Draft | null }) {
  const router = useRouter();
  const hasDraft = draft !== null && Object.values(draft.entries).some((e) => e.text.trim() !== "");
  const [date, setDate] = useState(hasDraft && draft.date <= latest ? draft.date : latest);
  const [entries, setEntries] = useState<Record<number, QuantityEntry>>(
    hasDraft ? draft.entries : {},
  );
  const [restored, setRestored] = useState(hasDraft);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  // Berhasil dan sedang pindah ke halaman Stok: tombol menampilkan centang.
  const [done, setDone] = useState(false);

  const dirty = Object.values(entries).some((entry) => entry.text.trim() !== "");
  useEffect(() => {
    writeDraft(warehouseId, dirty ? { date, entries } : null);
  }, [warehouseId, date, entries, dirty]);

  // Hasil baca satu barang: kosong berarti 0; null bila isiannya tidak bisa dibaca.
  const valueOf = (item: OpeningItem) => {
    const entry = entries[item.itemId] ?? emptyQuantityEntry;
    if (entry.text.trim() === "") return "0";
    const result = resolveQuantityEntry(entry, { wholeOnly: item.unit === "pcs" });
    return result.kind === "ready" ? result.text : null;
  };
  const unfilled = items.filter((item) => (entries[item.itemId]?.text ?? "").trim() === "");
  const filled = items.length - unfilled.length;

  const shown = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const list = items.filter(
      (item) =>
        (!onlyEmpty || (entries[item.itemId]?.text ?? "").trim() === "") &&
        (keyword === "" ||
          item.name.toLowerCase().includes(keyword) ||
          item.code.toLowerCase().includes(keyword)),
    );
    const byName = (a: OpeningItem, b: OpeningItem) => a.name.localeCompare(b.name, "id");
    return [...list].sort((a, b) =>
      sort === "code"
        ? a.code.localeCompare(b.code)
        : sort === "category"
          ? a.category.localeCompare(b.category, "id") || byName(a, b)
          : byName(a, b),
    );
  }, [items, entries, onlyEmpty, query, sort]);

  // Masalah pertama beserta barangnya, supaya halaman bisa langsung menunjuk kolom yang salah.
  function check(): { message: string; item?: OpeningItem } | null {
    if (date > today) return { message: "Tanggal tidak boleh lebih dari hari ini." };
    if (date > latest) {
      return {
        message: `Tanggal hitung paling lambat ${formatDateKey(latest)}, hari pertama ada catatan stok ${warehouseName}.`,
      };
    }
    const wrong = items.find((item) => valueOf(item) === null);
    if (wrong) {
      return {
        item: wrong,
        message:
          wrong.unit === "pcs"
            ? `${wrong.name}: isi bilangan bulat, karena satuannya pcs.`
            : `${wrong.name}: angkanya belum bisa dibaca. Pakai koma untuk desimal, misalnya 0,5.`,
      };
    }
    return null;
  }

  function showProblem(problem: { message: string; item?: OpeningItem }) {
    setError(problem.message);
    toast.error(problem.message);
    if (!problem.item) return;
    const itemId = problem.item.itemId;
    // Kolom yang salah mungkin tersembunyi oleh pencarian.
    setQuery("");
    setOnlyEmpty(false);
    requestAnimationFrame(() => {
      const field = document.getElementById(`opening-${itemId}`);
      field?.scrollIntoView({ block: "center", behavior: "smooth" });
      field?.focus({ preventScroll: true });
    });
  }

  function submit() {
    setConfirming(false);
    startTransition(async () => {
      const result = await setOpeningStockAction({
        warehouseId,
        date,
        entries: items.map((item) => ({
          itemId: item.itemId,
          physicalQuantity: valueOf(item)!,
        })),
      });
      if (!result.ok) {
        setError(result.message);
        toast.error(result.message);
        return;
      }
      writeDraft(warehouseId, null);
      setEntries({});
      toast.success(`Stok awal ${warehouseName} disimpan.`);
      setDone(true);
      router.push(`/super/stock?warehouse=${warehouseId}`);
    });
  }

  return (
    <>
      <LeaveGuard when={dirty && !pending} title={`Stok awal ${warehouseName} belum disimpan`} />

      {restored ? (
        <div className="flex flex-col gap-fib-2 rounded-xl bg-latte p-fib-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-fib-1 text-sm text-latte-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            Isian yang belum disimpan dipulihkan.
          </p>
          <Button
            variant="outline"
            className="h-11 shrink-0 bg-card px-fib-3"
            onClick={() => {
              setEntries({});
              setDate(latest);
              setRestored(false);
            }}
          >
            Kosongkan isian
          </Button>
        </div>
      ) : null}

      <SectionCard
        title="Hasil hitung semua barang"
        action={
          <p className="text-sm text-muted-foreground">
            {filled} dari {items.length} barang diisi
          </p>
        }
      >
        <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-end">
          <div className="grid grid-cols-2 gap-fib-2 lg:flex">
            <Field label="Urutkan" htmlFor="opening-sort">
              <Select
                id="opening-sort"
                value={sort}
                onChange={(event) => setSort(event.target.value as Sort)}
                wrapperClassName="w-full lg:w-48"
              >
                <option value="name">Nama (A–Z)</option>
                <option value="category">Kategori</option>
                <option value="code">Kode barang</option>
              </Select>
            </Field>
            <Field label="Tanggal hitung" htmlFor="opening-date">
              <DateField
                id="opening-date"
                value={date}
                max={latest}
                onChange={setDate}
                className="w-full lg:w-64"
              />
            </Field>
          </div>
          <SwitchField
            label="Hanya yang belum diisi"
            checked={onlyEmpty}
            onChange={setOnlyEmpty}
            className="w-fit"
          />
          <div className="relative min-w-0 lg:ml-auto lg:w-80">
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama atau kode barang"
              aria-label="Cari barang"
              className="h-11 pr-10"
            />
            <Search
              className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada barang yang cocok.</p>
        ) : (
          <ul className="flex flex-col">
            {shown.map((item) => (
              <li
                key={item.itemId}
                className="grid grid-cols-1 gap-fib-1 border-b py-fib-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-center sm:gap-fib-3"
              >
                <div className="flex min-w-0 flex-col leading-tight">
                  <label htmlFor={`opening-${item.itemId}`} className="truncate font-medium">
                    {item.name}
                  </label>
                  <p className="text-xs text-muted-foreground">
                    {item.code} · {item.category}
                  </p>
                </div>
                <QuantityField
                  id={`opening-${item.itemId}`}
                  label={`Sisa ${item.name}`}
                  entry={entries[item.itemId] ?? emptyQuantityEntry}
                  unit={item.unit}
                  disabled={pending}
                  onChange={(entry) =>
                    setEntries((current) => ({ ...current, [item.itemId]: entry }))
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {/* Menempel di bawah layar, bersama pesan galat supaya selalu terlihat. */}
      <div
        className={cn(
          actionBarClass,
          "flex flex-col gap-fib-1 sm:flex-row sm:items-center sm:justify-between",
        )}
      >
        <div className="px-fib-1">
          <FormError message={error} />
        </div>
        <Button
          className={cn("h-11 shrink-0 px-fib-3", done && "disabled:opacity-100")}
          disabled={pending || done}
          onClick={() => {
            const problem = check();
            if (problem) showProblem(problem);
            else {
              setError(null);
              setConfirming(true);
            }
          }}
        >
          <ButtonStatus pending={pending} done={done}>
            Simpan stok awal
          </ButtonStatus>
        </Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Simpan stok awal {warehouseName}?</AlertDialogTitle>
            <AlertDialogDescription>
              {filled} barang diisi dan {items.length - filled} barang dihitung 0, per{" "}
              {formatDateKey(date)}. Setelah disimpan, stok awal tidak bisa diatur ulang.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {unfilled.length > 0 ? (
            <div className="flex flex-col gap-1 rounded-lg bg-surface p-fib-2 text-sm">
              <p className="font-medium">Dihitung 0:</p>
              <p className="text-muted-foreground">
                {unfilled
                  .slice(0, 8)
                  .map((item) => item.name)
                  .join(", ")}
                {unfilled.length > 8 ? ` dan ${unfilled.length - 8} barang lainnya` : ""}
              </p>
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button onClick={submit}>Ya, simpan</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
