"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import {
  CalendarOff,
  CircleCheck,
  Clock,
  Lock,
  PackageSearch,
  PencilLine,
  TriangleAlert,
} from "lucide-react";

import { actionBarClass } from "@/components/shared/action-bar";
import { DayTabs } from "@/components/shared/day-tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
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
import { markHolidayAction, submitCountAction } from "@/features/stock/actions";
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
import { countInputId } from "@/features/stock/components/count/count-fields";
import type { CountItem } from "@/features/stock/types";
import {
  formatClock,
  formatDateKey,
  formatDayMonthKey,
  formatQuantity,
  weekdayOfKey,
} from "@/lib/format";
import { isUnusualUsage } from "@/lib/usage-alert";
import { roundQuantity } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import type { CountSheet } from "@/server/dto/counts";
import { correctionText, countStatus } from "@/lib/count-status";
import { ButtonStatus } from "@/components/shared/button-status";

type Surplus = { name: string; unit: string; expected: number; physical: number };
// Pemakaian hari ini jauh di atas rata-rata 7 hari (Tahap 3 #11).
type Unusual = { name: string; unit: string; usage: number; typical: number };
type Flags = {
  confirmNoChange?: boolean;
  confirmSurplus?: boolean;
  confirmCancelHoliday?: boolean;
};
type Confirm =
  | { kind: "no_change" }
  | { kind: "holiday" }
  // Selalu muncul sebelum mengirim: ringkasan isian, ditambah selisih atau pemakaian tidak biasa bila ada.
  | { kind: "review"; rows: Surplus[]; unusual: Unusual[] }
  // Tanggal ini ditandai libur; mengirim laporan membatalkan libur (spesifikasi 3.8).
  | { kind: "cancel_holiday"; flags: Flags };

type CountFormProps = {
  date: string;
  today: string;
  late: boolean;
  pastDeadline: boolean;
  session: CountSheet["session"];
  days: CountSheet["days"];
  items: CountItem[];
  warehouseName: string;
};

const DRAFT_PREFIX = "lt_daily_count_draft_";
const countDraftKey = (date: string) => `${DRAFT_PREFIX}${date}`;

type CountDraft = Record<string, CountEntry>;

function readCountDraft(date: string): CountDraft | null {
  try {
    const raw = window.localStorage.getItem(countDraftKey(date));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as CountDraft;
  } catch {
    return null;
  }
}

function writeCountDraft(date: string, draft: CountDraft | null) {
  try {
    if (draft && Object.values(draft).some((e) => (e.text ?? "").trim() !== "")) {
      window.localStorage.setItem(countDraftKey(date), JSON.stringify(draft));
    } else {
      window.localStorage.removeItem(countDraftKey(date));
    }
  } catch {}
}

function clearCountDraft(date: string) {
  try {
    window.localStorage.removeItem(countDraftKey(date));
  } catch {}
}

const subscribeNothing = () => () => {};

export function CountForm(props: CountFormProps) {
  const inBrowser = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  if (!inBrowser) return <div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />;
  return <CountFormBody {...props} draft={readCountDraft(props.date)} />;
}

// Rekap stok dikirim sekali per tanggal lalu terkunci. Hanya barang yang berubah yang perlu diisi.
function CountFormBody({
  date,
  today,
  late,
  pastDeadline,
  session,
  days,
  items,
  warehouseName,
  draft,
}: CountFormProps & { draft: CountDraft | null }) {
  // Tanggal libur tetap bisa diisi; mengirim laporan membatalkan status libur.
  const holiday = session?.status === "holiday";
  const locked = session !== null && !holiday;
  const initialSubmitted = useMemo(
    () =>
      Object.fromEntries(
        items
          .filter((item) => item.submitted !== null)
          .map((item) => [item.code, { text: String(item.submitted).replace(".", ",") }]),
      ),
    [items],
  );
  const [entries, setEntries] = useState<Record<string, CountEntry>>(() => {
    if (locked) return initialSubmitted;
    return { ...initialSubmitted, ...(draft ?? {}) };
  });
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [onlyFilled, setOnlyFilled] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const hasDraft =
    !locked && draft !== null && Object.values(draft).some((e) => (e.text ?? "").trim() !== "");

  useEffect(() => {
    if (!locked) {
      writeCountDraft(date, entries);
    }
  }, [date, entries, locked]);

  const results = useMemo(
    () =>
      new Map(
        items.map((item) => [item.code, resolveEntry(item, entries[item.code] ?? emptyEntry)]),
      ),
    [items, entries],
  );
  const isReady = (code: string) => results.get(code)?.kind === "ready";
  const readyCount = items.filter((item) => isReady(item.code)).length;
  // Isian yang belum bisa dikirim: angka yang ditolak aturan baca (spesifikasi 3.2).
  const blockedCount = items.filter((item) => {
    const kind = results.get(item.code)?.kind;
    return kind === "invalid";
  }).length;

  const categories = useMemo(() => [...new Set(items.map((item) => item.category))], [items]);

  const isFilled = (item: CountItem) => (entries[item.code]?.text ?? "").trim() !== "";
  const groups = groupCountItems(items, {
    query,
    category,
    hide: (item) => onlyFilled && !isFilled(item),
  });

  const getEntry = (code: string) => entries[code] ?? emptyEntry;
  const setEntry = (code: string, entry: CountEntry) =>
    setEntries((current) => ({ ...current, [code]: entry }));

  function readyEntries() {
    return items.flatMap((item) => {
      const result = results.get(item.code);
      return result?.kind === "ready"
        ? [{ item, physical: result.physical, text: result.text }]
        : [];
    });
  }

  function send(flags: Flags) {
    setConfirm(null);
    setError(null);
    startTransition(async () => {
      const result = await submitCountAction({
        date,
        entries: readyEntries().map(({ item, text }) => ({
          itemId: item.itemId,
          physicalQuantity: text,
        })),
        ...flags,
      });
      if (result.ok) {
        clearCountDraft(date);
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
        setConfirm({ kind: "review", rows, unusual: [] });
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
      toast.error(result.message);
    });
  }

  // Menampilkan isian salah pertama (urutan tampilan): saringan dilepas, kelompoknya dibuka, lalu difokus.
  function jumpToInvalid() {
    const target = groupCountItems(items, { query: "", category: "all", hide: () => false })
      .flatMap((group) => group.items)
      .find((item) => results.get(item.code)?.kind === "invalid");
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

  function handleSubmit() {
    if (blockedCount > 0) {
      jumpToInvalid();
      return;
    }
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
    // Pemakaian = catatan sistem − sisa fisik; dibandingkan dengan rata-rata 7 hari outlet ini.
    const unusual = ready.flatMap(({ item, physical }) => {
      const usage = roundQuantity(item.expected - physical);
      return isUnusualUsage(usage, item.typicalUsage)
        ? [{ name: item.name, unit: item.baseUnit, usage, typical: item.typicalUsage! }]
        : [];
    });
    setConfirm({ kind: "review", rows: surplus, unusual });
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

  return (
    <>
      <DayTabs
        days={days.map((day) => ({
          date: day.date,
          status: countStatus(day, today, pastDeadline).label,
        }))}
        active={date}
        today={today}
        basePath="/outlet/counts"
        label="Tanggal rekap stok"
      />

      {hasDraft && !locked ? (
        <div className="flex items-center justify-between gap-fib-2 rounded-lg border border-warning-strong/40 bg-warning-soft px-fib-2 py-2 text-xs text-warning">
          <span>Melanjutkan isian draf sebelumnya yang belum dikirim.</span>
          <button
            type="button"
            onClick={() => {
              clearCountDraft(date);
              setEntries(initialSubmitted);
              toast.info("Draf isian dibersihkan.");
            }}
            className="font-medium underline hover:text-foreground"
          >
            Bersihkan draf
          </button>
        </div>
      ) : null}

      {session ? (
        <div
          role="status"
          className={cn(
            "flex items-start gap-fib-1 rounded-lg p-fib-2 text-sm",
            session.status === "holiday"
              ? "bg-surface text-foreground"
              : "bg-success-soft text-success",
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
              <p className="text-xs opacity-80">Oleh {session.completedBy}.</p>
            ) : (
              <p className="flex items-center gap-1 text-xs opacity-80">
                <Lock className="size-3.5" aria-hidden />
                Oleh {session.completedBy}, pukul {formatClock(new Date(session.completedAt))}.
              </p>
            )}
            {/* Angka yang diganti Super Admin diberi jejak, supaya tidak tampak berubah sendiri. */}
            {session.correction ? (
              <p className="flex items-center gap-1 text-xs opacity-80">
                <PencilLine className="size-3.5 shrink-0" aria-hidden />
                {correctionText(session.correction, date)}
              </p>
            ) : null}
          </div>
        </div>
      ) : late ? (
        <p className="flex items-start gap-fib-1 rounded-lg bg-warning-soft p-fib-2 text-sm text-warning">
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
          Rekap kemarin, dicatat terlambat.
        </p>
      ) : null}

      <SectionCard title={`Rekap ${warehouseName} · ${formatDateKey(date)}`}>
        <CountToolbar
          query={query}
          onQueryChange={setQuery}
          categories={categories}
          category={category}
          onCategoryChange={setCategory}
          toggle={{ label: "Hanya yang diubah", checked: onlyFilled, onChange: setOnlyFilled }}
        />

        {groups.length === 0 ? (
          <EmptyState
            plain
            icon={PackageSearch}
            title={
              items.length === 0 ? "Belum ada barang terdaftar" : "Tidak ada barang yang cocok"
            }
          />
        ) : (
          <CountGroups
            groups={groups}
            isFilled={(item) => isReady(item.code)}
            filledLabel={(filled) => (filled > 0 ? `${filled} diubah` : null)}
            collapsed={collapsed}
            onCollapsedChange={setCollapsed}
            renderRow={(item) => (
              <CountRow
                key={item.code}
                item={item}
                entry={getEntry(item.code)}
                disabled={pending}
                readOnly={locked}
                onChange={(entry) => setEntry(item.code, entry)}
              />
            )}
          />
        )}
      </SectionCard>

      <FormError message={error} />

      {/* Bilah bawah: "libur" di kiri, jauh dari tombol kirim; jumlah barang diubah atau isian salah
          di samping tombol kirim. */}
      {locked ? null : (
        <div className={cn(actionBarClass, "flex items-center justify-between gap-fib-3")}>
          {holiday ? (
            <span />
          ) : (
            <Button
              variant="outline"
              className="h-11 px-fib-2"
              disabled={pending}
              onClick={() => setConfirm({ kind: "holiday" })}
            >
              {date === today ? "Hari ini libur" : "Kemarin libur"}
            </Button>
          )}
          <div className="flex items-center gap-fib-3">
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
                {readyCount === 0 ? (
                  "Belum ada yang diubah"
                ) : (
                  <>
                    <span className="font-semibold text-foreground">{readyCount} barang</span>{" "}
                    diubah
                  </>
                )}
              </p>
            )}
            <Button className="h-11 px-fib-3" disabled={pending} onClick={handleSubmit}>
              <ButtonStatus pending={pending} pendingLabel="Mengirim...">
                Kirim laporan
              </ButtonStatus>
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
          {confirm?.kind === "review" ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Kirim rekap {weekdayOfKey(date)}, {formatDayMonthKey(date)}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {readyCount} barang diubah, {items.length - readyCount} sama dengan catatan.
                  Setelah dikirim, rekap dan barang terbuang tanggal ini terkunci.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {confirm.rows.length > 0 ? (
                <div className="flex flex-col gap-1 text-sm">
                  <p className="flex items-center gap-fib-1 font-medium">
                    <TriangleAlert className="size-4 shrink-0 text-warning-strong" aria-hidden />
                    Selisih terdeteksi
                  </p>
                  <ul className="flex flex-col">
                    {confirm.rows.map((row) => (
                      <li
                        key={row.name}
                        className="flex justify-between gap-fib-2 border-b py-fib-1"
                      >
                        <span className="font-medium">{row.name}</span>
                        <span className="text-right text-muted-foreground">
                          catatan {formatQuantity(row.expected, row.unit)}, sisa{" "}
                          {formatQuantity(row.physical, row.unit)} (lebih{" "}
                          {formatQuantity(roundQuantity(row.physical - row.expected), row.unit)})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {confirm.unusual.length > 0 ? (
                <div className="flex flex-col gap-1 text-sm">
                  <p className="flex items-center gap-fib-1 font-medium">
                    <TriangleAlert className="size-4 shrink-0 text-warning-strong" aria-hidden />
                    Pemakaian tidak biasa
                  </p>
                  <ul className="flex flex-col">
                    {confirm.unusual.map((row) => (
                      <li
                        key={row.name}
                        className="flex justify-between gap-fib-2 border-b py-fib-1"
                      >
                        <span className="font-medium">{row.name}</span>
                        <span className="text-right text-muted-foreground">
                          dipakai {formatQuantity(row.usage, row.unit)}, biasanya ±
                          {formatQuantity(row.typical, row.unit)} per hari
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <AlertDialogFooter>
                {confirm.rows.length > 0 || confirm.unusual.length > 0 ? (
                  <>
                    <AlertDialogCancel>Periksa lagi</AlertDialogCancel>
                    <Button onClick={() => send({ confirmSurplus: true })}>Ya, sudah benar</Button>
                  </>
                ) : (
                  <>
                    <AlertDialogCancel>Kembali</AlertDialogCancel>
                    <Button onClick={() => send({})}>Ya, kirim</Button>
                  </>
                )}
              </AlertDialogFooter>
            </>
          ) : confirm?.kind === "cancel_holiday" ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Batalkan status libur?</AlertDialogTitle>
                <AlertDialogDescription>
                  {formatDateKey(date)} ditandai libur. Status libur batal bila rekap dikirim.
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
                    ? "Isian yang sudah diketik tidak disimpan."
                    : "Semua stok dianggap sama dengan catatan. Setelah dikirim, rekap dan barang terbuang tanggal ini terkunci."}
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
