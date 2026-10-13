"use client";

import { useState } from "react";
import { CalendarOff, CircleCheck } from "lucide-react";

import { MoneyInput } from "@/components/shared/money-input";
import { cardClass } from "@/components/shared/section-card";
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
  ExpenseList,
  isExpenseIncomplete,
} from "@/features/finance/components/expense-list";
import { ReportSummary } from "@/features/finance/components/report-summary";
import { computeTotals, shiftTotal } from "@/features/finance/lib/totals";
import type { DailyReportDraft, Money } from "@/features/finance/types";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

type ReportStatus = "editing" | "saved" | "holiday";

type DailyReportFormProps = {
  initial: DailyReportDraft;
  categories: string[];
  warehouseName: string;
};

// Satu langkah pengisian: nomor urut, judul, isian, lalu totalnya di baris paling bawah.
function Step({
  number,
  title,
  totalLabel,
  total,
  children,
}: {
  number: number;
  title: string;
  totalLabel?: string;
  total?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(cardClass, "flex flex-col gap-fib-3 p-fib-2 sm:p-fib-3")}>
      <div className="flex items-center gap-fib-2">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
          aria-hidden
        >
          {number}
        </span>
        <h2 className="flex-1 text-lg">{title}</h2>
      </div>
      {children}
      {total ? (
        <p className="flex items-baseline justify-between gap-fib-2 border-t pt-fib-2 font-semibold">
          <span>{totalLabel}</span>
          <span>{total}</span>
        </p>
      ) : null}
    </section>
  );
}

// TAHAP DESAIN: isian hanya disimpan di layar dan hilang saat halaman dimuat ulang.
export function DailyReportForm({ initial, categories, warehouseName }: DailyReportFormProps) {
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState<ReportStatus>("editing");
  const [confirmHoliday, setConfirmHoliday] = useState(false);

  const totals = computeTotals(draft);
  const locked = status !== "editing";
  const incompleteCount = draft.expenses.filter(isExpenseIncomplete).length;

  function set<Key extends keyof DailyReportDraft>(key: Key, value: DailyReportDraft[Key]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function setShift(shiftNumber: number, field: "cash" | "qris", value: Money) {
    set(
      "shifts",
      draft.shifts.map((shift) =>
        shift.shiftNumber === shiftNumber ? { ...shift, [field]: value } : shift,
      ),
    );
  }

  return (
    <>
      {locked ? (
        <div className="flex flex-col gap-fib-1 rounded-xl bg-emerald-50 p-fib-2 text-sm text-emerald-800 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-fib-1 font-medium">
            {status === "holiday" ? (
              <CalendarOff className="size-5 shrink-0" aria-hidden />
            ) : (
              <CircleCheck className="size-5 shrink-0" aria-hidden />
            )}
            {status === "holiday"
              ? "Hari ini ditandai libur."
              : "Laporan hari ini tersimpan. Bisa diubah sampai pukul 23.00."}
          </p>
          <Button
            variant="outline"
            className="h-9 px-fib-2"
            onClick={() => setStatus("editing")}
          >
            Ubah lagi
          </Button>
        </div>
      ) : null}

      {/* Diisi berurutan dari atas ke bawah. Di laptop, ringkasan menempel di kanan
          (61,8% : 38,2%); di HP ringkasan muncul setelah semua langkah. */}
      <div className="grid items-start gap-fib-3 xl:grid-cols-[61.8fr_38.2fr]">
        <div className="flex flex-col gap-fib-3">
          <Step
            number={1}
            title="Penjualan di kasir"
            totalLabel="Total penjualan di kasir"
            total={formatRupiah(totals.cash + totals.qris)}
          >
            <div className="flex flex-col gap-fib-2">
              <div
                className="hidden grid-cols-[5rem_1fr_1fr_8rem] gap-fib-2 text-sm font-medium sm:grid"
                aria-hidden
              >
                <span />
                <span>Tunai</span>
                <span>QRIS</span>
                <span className="text-right">Jumlah</span>
              </div>
              {draft.shifts.map((shift) => (
                <div
                  key={shift.shiftNumber}
                  className="grid grid-cols-2 items-center gap-fib-2 max-sm:border-b max-sm:pb-fib-2 sm:grid-cols-[5rem_1fr_1fr_8rem]"
                >
                  <p className="col-span-2 font-medium sm:col-span-1">Shift {shift.shiftNumber}</p>
                  <div className="flex flex-col gap-fib-1">
                    <Label htmlFor={`shift-${shift.shiftNumber}-cash`} className="sm:sr-only">
                      Tunai
                    </Label>
                    <MoneyInput
                      id={`shift-${shift.shiftNumber}-cash`}
                      value={shift.cash}
                      disabled={locked}
                      onChange={(value) => setShift(shift.shiftNumber, "cash", value)}
                    />
                  </div>
                  <div className="flex flex-col gap-fib-1">
                    <Label htmlFor={`shift-${shift.shiftNumber}-qris`} className="sm:sr-only">
                      QRIS
                    </Label>
                    <MoneyInput
                      id={`shift-${shift.shiftNumber}-qris`}
                      value={shift.qris}
                      disabled={locked}
                      onChange={(value) => setShift(shift.shiftNumber, "qris", value)}
                    />
                  </div>
                  <p className="col-span-2 text-sm sm:col-span-1 sm:text-right">
                    <span className="text-muted-foreground sm:hidden">Jumlah shift: </span>
                    <span className="font-medium">
                      {formatRupiah(shiftTotal(shift.cash, shift.qris))}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </Step>

          <Step
            number={2}
            title="Pesanan online"
            totalLabel="Total pesanan online"
            total={formatRupiah(totals.delivery)}
          >
            <div className="grid gap-fib-2 sm:grid-cols-3">
              {(
                [
                  ["goFood", "GoFood"],
                  ["grabFood", "GrabFood"],
                  ["shopeeFood", "ShopeeFood"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex flex-col gap-fib-1">
                  <Label htmlFor={key}>{label}</Label>
                  <MoneyInput
                    id={key}
                    value={draft[key]}
                    disabled={locked}
                    onChange={(value) => set(key, value)}
                  />
                </div>
              ))}
            </div>
          </Step>

          <Step
            number={3}
            title="Pengeluaran"
            totalLabel="Total pengeluaran"
            total={formatRupiah(totals.expenses)}
          >
            <ExpenseList
              expenses={draft.expenses}
              categories={categories}
              disabled={locked}
              onChange={(expenses) => set("expenses", expenses)}
            />
          </Step>

          <Step number={4} title="Uang tunai di laci">
            <div className="grid gap-fib-2 sm:grid-cols-3">
              <div className="flex flex-col gap-fib-1">
                <Label htmlFor="opening-cash">Kas</Label>
                <MoneyInput
                  id="opening-cash"
                  value={draft.openingCash}
                  disabled={locked}
                  onChange={(value) => set("openingCash", value)}
                />
              </div>
              <div className="flex flex-col gap-fib-1">
                <Label htmlFor="cash-deposit">Setor tunai</Label>
                <MoneyInput
                  id="cash-deposit"
                  value={draft.cashDeposit}
                  disabled={locked}
                  onChange={(value) => set("cashDeposit", value)}
                />
              </div>
              <div className="flex flex-col gap-fib-1">
                <Label htmlFor="cash-difference">Selisih (opsional)</Label>
                <MoneyInput
                  id="cash-difference"
                  value={draft.cashDifference}
                  disabled={locked}
                  onChange={(value) => set("cashDifference", value)}
                />
              </div>
            </div>
          </Step>

          <Step number={5} title="Catatan">
            <div className="grid gap-fib-2 sm:grid-cols-[38.2fr_61.8fr]">
              <div className="flex flex-col gap-fib-1">
                <Label htmlFor="report-filled-by">Diisi oleh (opsional)</Label>
                <Input
                  id="report-filled-by"
                  value={draft.filledBy}
                  disabled={locked}
                  onChange={(event) => set("filledBy", event.target.value)}
                  placeholder="Nama karyawan"
                  autoComplete="off"
                  className="h-11"
                />
              </div>
              <div className="flex flex-col gap-fib-1">
                <Label htmlFor="report-note">Catatan (opsional)</Label>
                <Input
                  id="report-note"
                  value={draft.note}
                  disabled={locked}
                  onChange={(event) => set("note", event.target.value)}
                  placeholder="Hal yang perlu diketahui Super Admin"
                  autoComplete="off"
                  className="h-11"
                />
              </div>
            </div>
          </Step>
        </div>

        <ReportSummary
          cash={totals.cash}
          qris={totals.qris}
          delivery={totals.delivery}
          income={totals.income}
          expenses={totals.expenses}
          expectedDeposit={totals.expectedDeposit}
          enteredDeposit={draft.cashDeposit}
          className="xl:sticky xl:top-[5.8rem]"
        />
      </div>

      {locked ? null : (
        <div className="sticky bottom-[5.25rem] z-20 flex flex-col gap-fib-1 rounded-xl bg-card p-fib-1 shadow-lg ring-1 ring-black/10 sm:flex-row sm:items-center sm:justify-between lg:bottom-fib-2">
          <p className="px-fib-1 text-xs text-muted-foreground">
            {incompleteCount > 0
              ? `${incompleteCount} baris pengeluaran belum lengkap.`
              : "Bisa diisi dan diubah sampai pukul 23.00."}
          </p>
          <div className="grid grid-cols-[38.2fr_61.8fr] gap-fib-1 sm:flex">
            <Button
              variant="outline"
              className="h-11 px-fib-2"
              onClick={() => setConfirmHoliday(true)}
            >
              Hari ini libur
            </Button>
            <Button
              className="h-11 px-fib-3"
              disabled={incompleteCount > 0}
              onClick={() => setStatus("saved")}
            >
              Simpan laporan
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={confirmHoliday} onOpenChange={setConfirmHoliday}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tandai {warehouseName} libur hari ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Laporan hari ini tidak perlu diisi. Angka yang sudah diketik tidak disimpan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <AlertDialogAction onClick={() => setStatus("holiday")}>
              Ya, hari ini libur
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
