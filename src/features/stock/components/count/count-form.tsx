"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  CalendarOff,
  ChevronDown,
  CircleCheck,
  Clock,
  Lock,
  PackageSearch,
  Search,
  TriangleAlert,
} from "lucide-react";

import { DayTabs } from "@/components/shared/day-tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { FormError } from "@/components/shared/form-error";
import { NativeSelect } from "@/components/shared/native-select";
import { SectionCard } from "@/components/shared/section-card";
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
import { Label } from "@/components/ui/label";
import { markHolidayAction, submitCountAction } from "@/features/stock/actions";
import {
  emptyEntry,
  resolveEntry,
  type CountEntry,
} from "@/features/stock/components/count/count-fields";
import { countGrid, CountRow } from "@/features/stock/components/count/count-row";
import type { CountItem } from "@/features/stock/types";
import { formatClock, formatDateKey, formatQuantity } from "@/lib/format";
import { roundQuantity } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import type { CountDayStatus, CountSheet } from "@/server/dto/counts";

const chipClass =
  "h-11 rounded-lg border bg-card px-fib-2 text-sm font-medium whitespace-nowrap shadow-xs transition-colors";

const dayStatusLabel: Record<CountDayStatus, string> = {
  open: "Belum dikirim",
  completed: "Terkirim",
  holiday: "Libur",
};

type Surplus = { name: string; unit: string; expected: number; physical: number };
type Flags = {
  confirmNoChange?: boolean;
  confirmSurplus?: boolean;
  confirmCancelHoliday?: boolean;
};
type Confirm =
  | { kind: "no_change" }
  | { kind: "holiday" }
  | { kind: "surplus"; rows: Surplus[] }
  // Tanggal ini ditandai libur; mengirim laporan membatalkan libur (spesifikasi 3.8).
  | { kind: "cancel_holiday"; flags: Flags };

type CountFormProps = {
  date: string;
  today: string;
  late: boolean;
  session: CountSheet["session"];
  days: CountSheet["days"];
  items: CountItem[];
  warehouseName: string;
};

// Rekap stok dikirim sekali per tanggal lalu terkunci. Hanya barang yang berubah yang perlu diisi.
export function CountForm({
  date,
  today,
  late,
  session,
  days,
  items,
  warehouseName,
}: CountFormProps) {
  // Tanggal libur tetap bisa diisi; mengirim laporan membatalkan status libur.
  const holiday = session?.status === "holiday";
  const locked = session !== null && !holiday;
  const [entries, setEntries] = useState<Record<string, CountEntry>>(() =>
    Object.fromEntries(
      items
        .filter((item) => item.submitted !== null)
        .map((item) => [
          item.code,
          { text: String(item.submitted).replace(".", ","), reading: null },
        ]),
    ),
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  // Kode barang yang disembunyikan oleh "Sembunyikan yang sudah diisi". Dicatat saat sakelar dinyalakan,
  // supaya baris yang sedang diketik tidak hilang di tengah pengisian.
  const [hiddenCodes, setHiddenCodes] = useState<Set<string> | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const results = useMemo(
    () =>
      new Map(
        items.map((item) => [item.code, resolveEntry(item, entries[item.code] ?? emptyEntry)]),
      ),
    [items, entries],
  );
  const isReady = (code: string) => results.get(code)?.kind === "ready";
  const readyCount = items.filter((item) => isReady(item.code)).length;
  // Isian yang belum bisa dikirim: angka salah, pecahan untuk pcs, atau angka ambigu.
  const blockedCount = items.filter((item) => {
    const kind = results.get(item.code)?.kind;
    return kind === "invalid" || kind === "ambiguous" || kind === "fractional";
  }).length;

  const categories = useMemo(() => [...new Set(items.map((item) => item.category))], [items]);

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
      .map((name) => ({ name, items: visible.filter((item) => item.category === name) }))
      .filter((group) => group.items.length > 0);
  }, [items, categories, category, hiddenCodes, query]);

  const getEntry = (code: string) => entries[code] ?? emptyEntry;
  const setEntry = (code: string, entry: CountEntry) =>
    setEntries((current) => ({ ...current, [code]: entry }));

  function readyEntries() {
    return items.flatMap((item) => {
      const result = results.get(item.code);
      return result?.kind === "ready" ? [{ item, physical: result.physical }] : [];
    });
  }

  function send(flags: Flags) {
    setConfirm(null);
    setError(null);
    startTransition(async () => {
      const result = await submitCountAction({
        date,
        entries: readyEntries().map(({ item, physical }) => ({
          itemId: item.itemId,
          physicalQuantity: String(physical),
        })),
        ...flags,
      });
      if (result.ok) {
        toast.success("Rekap stok berhasil dikirim.");
        return;
      }
      // Stok bisa berubah sejak halaman dibuka; server meminta konfirmasi ulang.
      if (result.code === "CONFIRM_SURPLUS" && Array.isArray(result.details?.surplus)) {
        const rows = (result.details.surplus as Record<string, string>[]).map((row) => ({
          name: row.name,
          unit: row.unit,
          expected: Number(row.expected),
          physical: Number(row.physicalQuantity),
        }));
        setConfirm({ kind: "surplus", rows });
        return;
      }
      if (result.code === "CONFIRM_NO_CHANGE") {
        setConfirm({ kind: "no_change" });
        return;
      }
      if (result.code === "CONFIRM_CANCEL_HOLIDAY") {
        setConfirm({ kind: "cancel_holiday", flags });
        return;
      }
      setError(result.message);
    });
  }

  function handleSubmit() {
    if (blockedCount > 0) return;
    const ready = readyEntries();
    if (ready.length === 0) {
      setConfirm({ kind: "no_change" });
      return;
    }
    const surplus = ready
      .filter(({ item, physical }) => physical > item.expected)
      .map(({ item, physical }) => ({
        name: item.name,
        unit: item.baseUnit,
        expected: item.expected,
        physical,
      }));
    if (surplus.length > 0) setConfirm({ kind: "surplus", rows: surplus });
    else send({});
  }

  function handleHoliday() {
    setConfirm(null);
    setError(null);
    startTransition(async () => {
      const result = await markHolidayAction(date);
      if (result.ok) toast.success("Ditandai libur.");
      else setError(result.message);
    });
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
      <DayTabs
        days={days.map((day) => ({ date: day.date, status: dayStatusLabel[day.status] }))}
        active={date}
        today={today}
        basePath="/outlet/count"
        label="Tanggal rekap stok"
      />

      {session ? (
        <div
          role="status"
          className={cn(
            "flex items-start gap-fib-1 rounded-lg p-fib-2 text-sm",
            session.status === "holiday"
              ? "bg-zinc-100 text-zinc-800"
              : "bg-emerald-50 text-emerald-800",
          )}
        >
          {holiday ? (
            <CalendarOff className="mt-0.5 size-5 shrink-0" aria-hidden />
          ) : (
            <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
          )}
          <div className="flex flex-col gap-0.5">
            <p className="font-medium">
              {holiday
                ? `${formatDateKey(date)} ditandai libur.`
                : session.noChange
                  ? `Rekap stok ${formatDateKey(date)} terkirim tanpa perubahan.`
                  : `Rekap stok ${formatDateKey(date)} terkirim.`}
            </p>
            {holiday ? (
              <p className="text-xs opacity-80">
                Ditandai oleh {session.completedBy}. Bila cabang ternyata buka, isi dan kirim
                laporan seperti biasa; status libur akan dibatalkan.
              </p>
            ) : (
              <p className="flex items-center gap-1 text-xs opacity-80">
                <Lock className="size-3.5" aria-hidden />
                Oleh {session.completedBy}, pukul {formatClock(new Date(session.completedAt))}.
                Hubungi Super Admin untuk mengoreksi.
              </p>
            )}
          </div>
        </div>
      ) : late ? (
        <p className="flex items-start gap-fib-1 rounded-lg bg-amber-50 p-fib-2 text-sm text-amber-800">
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
          Anda mengisi untuk kemarin. Isian ini dicatat sebagai isian terlambat.
        </p>
      ) : null}

      <SectionCard
        title="Sisa di gudang per barang"
        action={
          <p className="text-sm text-muted-foreground">
            {readyCount} dari {items.length} barang diisi
          </p>
        }
      >
        <div
          role="progressbar"
          aria-label="Kemajuan rekap stok"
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

        <div className="md:max-w-md">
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
          <div
            className="hidden flex-wrap gap-fib-1 sm:flex"
            role="group"
            aria-label="Filter kategori"
          >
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
            title={
              items.length === 0 ? "Belum ada barang terdaftar" : "Tidak ada barang yang cocok"
            }
            description={
              items.length === 0
                ? "Minta Super Admin mendaftarkan barang untuk outlet ini."
                : "Coba kata kunci atau filter lain."
            }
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
              <span>Tercatat</span>
              <span>Sisa di gudang</span>
              <span>Hasil</span>
            </div>

            {groups.map((group) => {
              const open = !collapsed.has(group.name);
              const filled = group.items.filter((item) => isReady(item.code)).length;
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
                          disabled={locked || pending}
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

      <FormError message={error} />

      {/* Tombol aksi selalu terlihat: di atas navigasi bawah pada HP. */}
      {locked ? null : (
        <div className="sticky bottom-[5.25rem] z-20 flex flex-col gap-fib-1 rounded-xl bg-card p-fib-1 shadow-lg ring-1 ring-black/10 sm:flex-row sm:items-center sm:justify-between lg:bottom-fib-2">
          <p className="px-fib-1 text-xs text-muted-foreground">
            {blockedCount > 0
              ? `${blockedCount} isian perlu diperbaiki sebelum bisa dikirim.`
              : "Isi hanya barang yang berubah. Setelah dikirim, isian terkunci. Batas pukul 23.00."}
          </p>
          <div
            className={cn("gap-fib-1 sm:flex", holiday ? "flex" : "grid grid-cols-[38.2fr_61.8fr]")}
          >
            {holiday ? null : (
              <Button
                variant="outline"
                className="h-11 px-fib-2"
                disabled={pending}
                onClick={() => setConfirm({ kind: "holiday" })}
              >
                {date === today ? "Hari ini libur" : "Kemarin libur"}
              </Button>
            )}
            <Button
              className="h-11 px-fib-3"
              disabled={blockedCount > 0 || pending}
              onClick={handleSubmit}
            >
              {pending ? "Mengirim..." : "Kirim laporan"}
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
          {confirm?.kind === "surplus" ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-fib-1">
                  <TriangleAlert className="size-5 text-amber-600" aria-hidden />
                  Selisih terdeteksi
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Sisa di gudang barang berikut lebih banyak dari catatan. Bila memang benar,
                  selisihnya disimpan dan ditandai untuk ditinjau Super Admin.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <ul className="flex flex-col text-sm">
                {confirm.rows.map((row) => (
                  <li key={row.name} className="flex justify-between gap-fib-2 border-b py-fib-1">
                    <span className="font-medium">{row.name}</span>
                    <span className="text-right text-muted-foreground">
                      catatan {formatQuantity(row.expected, row.unit)}, sisa{" "}
                      {formatQuantity(row.physical, row.unit)} (lebih{" "}
                      {formatQuantity(roundQuantity(row.physical - row.expected), row.unit)})
                    </span>
                  </li>
                ))}
              </ul>
              <AlertDialogFooter>
                <AlertDialogCancel>Periksa lagi</AlertDialogCancel>
                <Button onClick={() => send({ confirmSurplus: true })}>Ya, sudah benar</Button>
              </AlertDialogFooter>
            </>
          ) : confirm?.kind === "cancel_holiday" ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Batalkan status libur?</AlertDialogTitle>
                <AlertDialogDescription>
                  {formatDateKey(date)} ditandai libur. Bila laporan dikirim, status libur
                  dibatalkan dan laporan stok tersimpan.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Kembali</AlertDialogCancel>
                <Button onClick={() => send({ ...confirm.flags, confirmCancelHoliday: true })}>
                  Ya, kirim laporan
                </Button>
              </AlertDialogFooter>
            </>
          ) : (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {confirm?.kind === "holiday"
                    ? `Tandai ${warehouseName} libur ${date === today ? "hari ini" : "kemarin"}?`
                    : "Yakin tidak ada perubahan?"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {confirm?.kind === "holiday"
                    ? "Rekap stok dan laporan pemasukan tanggal ini tidak perlu diisi. Isian yang sudah diketik tidak disimpan."
                    : "Anda belum mengubah stok apa pun hari ini. Semua stok dianggap sama dengan catatan, lalu laporan terkunci."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Kembali</AlertDialogCancel>
                <Button
                  onClick={() =>
                    confirm?.kind === "holiday" ? handleHoliday() : send({ confirmNoChange: true })
                  }
                >
                  {confirm?.kind === "holiday" ? "Ya, libur" : "Ya, tidak ada perubahan"}
                </Button>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
