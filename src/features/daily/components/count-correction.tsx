"use client";

import { useMemo, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { Lock, PackageSearch } from "lucide-react";

import { cn } from "@/lib/utils";
import { actionBarClass } from "@/components/shared/action-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FieldError, invalidProps } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
import { LeaveGuard } from "@/components/shared/leave-guard";
import { SectionCard } from "@/components/shared/section-card";
import { CardCount } from "@/components/shared/card-count";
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
import { formatQuantity } from "@/lib/format";
import { correctCountAction } from "@/features/stock/actions";
import {
  countInputId,
  emptyEntry,
  needsCheck,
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
import { ButtonStatus } from "@/components/shared/button-status";
import { shortTextError } from "@/lib/reason";

const initialText = (item: CountItem) =>
  item.submitted === null ? "" : String(item.submitted).replace(".", ",");

// Koreksi rekap stok oleh Super Admin. Kolom yang dikosongkan menghapus isian barang itu.
// Alurnya seperti form lain: ubah angka di daftar, lalu "Tinjau koreksi" di bilah bawah membuka
// ringkasan perubahan (lama → baru) dan menanyakan alasannya sebelum disimpan. Hanya baris yang
// berubah yang dikirim; alasan wajib.
export function CountCorrection({
  warehouseId,
  date,
  title,
  headerAction,
  notice,
  items,
  central = false,
  closedMonth = null,
}: {
  warehouseId: number;
  date: string;
  // Gudang Pusat: yang dikoreksi adalah opname, dan kolom terakhir berisi selisih.
  central?: boolean;
  // Nama bulan yang sudah diakhiri ("Desember 2026"): angka hanya dibaca, tanpa bilah koreksi,
  // supaya penolakan server tidak baru ketahuan setelah semua isian diketik.
  closedMonth?: string | null;
  // Kepala daftar: outlet dan tanggal, dengan status laporan di kanan.
  title: string;
  headerAction: React.ReactNode;
  // Satu baris di atas daftar, misalnya jejak koreksi sebelumnya.
  notice?: React.ReactNode;
  items: CountItem[];
}) {
  const [entries, setEntries] = useState<Record<string, CountEntry>>(() =>
    Object.fromEntries(items.map((item) => [item.code, { text: initialText(item) }])),
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  // Bawaannya hanya barang yang diisi outlet (atau opname), ditambah yang sedang dikoreksi supaya
  // barisnya tidak hilang saat diketik. "Tampilkan semua barang" untuk mengoreksi barang lain.
  const [showAll, setShowAll] = useState(false);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("");
  const [reviewing, setReviewing] = useState(false);
  // Tombol simpan tetap aktif; alasan yang belum diisi ditandai di kolomnya setelah ditekan.
  const [reasonAttempted, setReasonAttempted] = useState(false);
  const reasonError = reasonAttempted ? shortTextError(reason, "Tulis alasan koreksi.") : undefined;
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
  const changedCodes = new Set(changes.map(({ item }) => item.code));
  // Isian yang ditolak aturan baca; bisa tersembunyi di kelompok tertutup atau oleh saringan.
  const invalid = items.filter(
    (item) => resolveEntry(item, entries[item.code] ?? emptyEntry).kind === "invalid",
  );
  // Pencarian dan saringan hanya untuk tampilan; isian barang yang tersembunyi tetap ikut disimpan.
  const categories = useMemo(() => [...new Set(items.map((item) => item.category))], [items]);
  const isFilled = (item: CountItem) => (entries[item.code]?.text ?? "").trim() !== "";
  const groups = groupCountItems(items, {
    query,
    category,
    hide: (item) => !showAll && item.submitted === null && !touched.has(item.code),
  });
  const filledCount = items.filter(isFilled).length;
  const checkCount = items.filter((item) =>
    needsCheck(item, entries[item.code] ?? emptyEntry, {
      difference: central,
      usageHint: !central,
    }),
  ).length;

  // Sama dengan Rekap Stok outlet: saringan dilepas, kelompoknya dibuka, lalu isian salah pertama
  // (urutan tampilan) difokus.
  function jumpToInvalid() {
    const target = groupCountItems(items, { query: "", category: "all", hide: () => false })
      .flatMap((group) => group.items)
      .find((item) => invalid.includes(item));
    if (!target) return;
    flushSync(() => {
      setQuery("");
      setCategory("all");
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
        setReviewing(false);
        toast.success(
          !result.data.changed
            ? "Tidak ada perubahan."
            : central
              ? "Opname dikoreksi dan stok Pusat dihitung ulang."
              : "Rekap stok dikoreksi dan barang terpakai dihitung ulang.",
        );
      }
    });
  }

  // Barang tanpa isian dihitung sama dengan catatan sistem (kolom Tercatat), bukan nol; ditulis
  // begitu supaya "kosong" tidak terbaca sebagai stok habis.
  const quantity = (item: CountItem, value: number | string | null) =>
    value === null
      ? `Ikut catatan (${formatQuantity(item.expected, item.baseUnit)})`
      : formatQuantity(Number(value), item.baseUnit);

  return (
    <>
      <SectionCard
        title={title}
        action={
          <div className="flex flex-wrap items-center gap-x-fib-3 gap-y-fib-1">
            {headerAction}
            <CardCount
              items={[
                { value: filledCount, label: "diisi" },
                { value: checkCount, label: "perlu dicek", tone: "pending" },
              ]}
            />
          </div>
        }
      >
        {notice}
        {closedMonth ? (
          <p className="-mt-fib-1 flex items-start gap-fib-1 text-sm text-muted-foreground">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            {closedMonth} sudah diakhiri, data stoknya terkunci.
          </p>
        ) : null}
        <CountToolbar
          query={query}
          onQueryChange={setQuery}
          categories={categories}
          category={category}
          onCategoryChange={setCategory}
          toggle={{ label: "Tampilkan semua barang", checked: showAll, onChange: setShowAll }}
        />
        {groups.length === 0 ? (
          <EmptyState
            plain
            icon={PackageSearch}
            title={
              !showAll && query.trim() === "" && category === "all"
                ? "Tidak ada barang yang diisi"
                : "Tidak ada barang yang cocok"
            }
          />
        ) : (
          <CountGroups
            groups={groups}
            // Kepala kelompok menghitung barang yang dikoreksi, bukan yang diisi karyawan.
            isFilled={(item) => changedCodes.has(item.code)}
            filledLabel={(changed) => (changed > 0 ? `${changed} diubah` : null)}
            collapsed={collapsed}
            onCollapsedChange={setCollapsed}
            lastColumn={central ? "Selisih" : "Terpakai"}
            renderRow={(item) => (
              <CountRow
                key={item.code}
                review
                difference={central}
                usageHint={!central}
                previous={
                  changedCodes.has(item.code)
                    ? `semula ${item.submitted === null ? "ikut catatan" : formatQuantity(item.submitted, item.baseUnit)}`
                    : undefined
                }
                item={item}
                entry={entries[item.code] ?? emptyEntry}
                disabled={pending}
                readOnly={closedMonth !== null}
                onChange={(entry) => {
                  setEntries((current) => ({ ...current, [item.code]: entry }));
                  setTouched((current) =>
                    current.has(item.code) ? current : new Set(current).add(item.code),
                  );
                }}
              />
            )}
          />
        )}
      </SectionCard>

      {closedMonth ? null : (
        <>
          {/* Bilah bawah: jumlah perubahan dan satu tombol, sama dengan form panjang lainnya. */}
          <div className={cn(actionBarClass, "flex items-center justify-between gap-fib-2")}>
            {invalid.length > 0 ? (
              <button
                type="button"
                onClick={jumpToInvalid}
                className="rounded-sm text-sm font-medium text-destructive underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {invalid.length} isian perlu diperbaiki
              </button>
            ) : (
              <p className="text-sm text-muted-foreground">
                {changes.length === 0 ? (
                  "Belum ada perubahan"
                ) : (
                  <>
                    <span className="font-semibold text-foreground">{changes.length} barang</span>{" "}
                    diubah
                  </>
                )}
              </p>
            )}
            {/* Isian salah tidak mematikan tombol: mengekliknya membawa ke isian itu. */}
            <Button
              className="h-11 px-fib-3"
              disabled={pending || (changes.length === 0 && invalid.length === 0)}
              onClick={() => {
                if (invalid.length > 0) {
                  jumpToInvalid();
                  return;
                }
                setError(null);
                setReviewing(true);
              }}
            >
              Tinjau koreksi
            </Button>
          </div>

          {/* Pindah outlet, tanggal, atau menu membuang koreksi yang belum disimpan. */}
          <LeaveGuard
            when={(changes.length > 0 || invalid.length > 0) && !pending}
            title="Koreksi belum disimpan"
            description={
              changes.length > 0
                ? `${changes.length} barang yang diubah akan kembali ke angka semula.`
                : undefined
            }
          />
        </>
      )}

      <Dialog
        open={reviewing}
        onOpenChange={(open) => {
          if (pending) return;
          setReviewing(open);
          if (!open) setReasonAttempted(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg">Simpan koreksi?</DialogTitle>
            <DialogDescription>
              {changes.length} barang ·{" "}
              {central ? "stok Pusat dihitung ulang." : "barang terpakai dihitung ulang."}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex max-h-64 flex-col divide-y overflow-y-auto rounded-lg border">
            {changes.map(({ item, physical }) => (
              <li
                key={item.code}
                className="flex items-center justify-between gap-fib-2 px-fib-2 py-fib-1 text-sm"
              >
                <span className="min-w-0 truncate font-medium">{item.name}</span>
                <span className="shrink-0 whitespace-nowrap">
                  <span className="text-muted-foreground">{quantity(item, item.submitted)}</span>
                  <span className="px-1.5 text-muted-foreground" aria-label="menjadi">
                    →
                  </span>
                  <span className="font-semibold">{quantity(item, physical)}</span>
                </span>
              </li>
            ))}
          </ul>
          <form
            className="flex flex-col gap-fib-3"
            onSubmit={(event) => {
              event.preventDefault();
              setReasonAttempted(true);
              if (reason.trim().length < 3) {
                document.getElementById("correct-count-reason")?.focus();
                return;
              }
              save();
            }}
          >
            <Field label="Alasan koreksi" htmlFor="correct-count-reason">
              <Input
                id="correct-count-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                autoComplete="off"
                autoFocus
                className="h-11"
                {...invalidProps(reasonError, "correct-count-reason")}
              />
              <FieldError id="correct-count-reason" message={reasonError} />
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
                <ButtonStatus pending={pending}>Simpan koreksi</ButtonStatus>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
