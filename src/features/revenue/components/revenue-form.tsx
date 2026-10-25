"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarOff, CircleCheck, Clock, Lock } from "lucide-react";

import { DayTabs } from "@/components/shared/day-tabs";
import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { MoneyInput } from "@/components/shared/money-input";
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
import { submitRevenueAction } from "@/features/revenue/actions";
import { formatClock, formatDateKey, formatRupiah } from "@/lib/format";
import type { RevenueDayStatus, SubmittedRevenue } from "@/server/dto/revenues";

const dayStatusLabel: Record<RevenueDayStatus, string> = {
  open: "Belum dikirim",
  submitted: "Terkirim",
  holiday: "Libur",
};

type RevenueFormProps = {
  date: string;
  today: string;
  late: boolean;
  status: RevenueDayStatus;
  submitted: SubmittedRevenue | null;
  days: { date: string; status: RevenueDayStatus }[];
};

// Laporan pemasukan harian: tunai, QRIS, dan pesan-antar online dari laporan kasir.
export function RevenueForm({ date, today, late, status, submitted, days }: RevenueFormProps) {
  const [cash, setCash] = useState<number | null>(null);
  const [qris, setQris] = useState<number | null>(null);
  const [gofood, setGofood] = useState<number | null>(null);
  const [grabfood, setGrabfood] = useState<number | null>(null);
  const [shopeefood, setShopeefood] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const total = (cash ?? 0) + (qris ?? 0) + (gofood ?? 0) + (grabfood ?? 0) + (shopeefood ?? 0);
  const holiday = status === "holiday";

  function send() {
    setConfirming(false);
    setError(null);
    startTransition(async () => {
      const result = await submitRevenueAction({
        date,
        cash: String(cash ?? 0),
        qris: String(qris ?? 0),
        gofood: String(gofood ?? 0),
        grabfood: String(grabfood ?? 0),
        shopeefood: String(shopeefood ?? 0),
        confirmZero: total === 0,
        // Dialog konfirmasi sudah menyebut bahwa libur akan dibatalkan.
        confirmCancelHoliday: holiday,
      });
      if (result.ok) {
        toast.success("Pemasukan berhasil dikirim.");
      } else {
        setError(result.message);
        toast.error(result.message);
      }
    });
  }

  return (
    <>
      <DayTabs
        days={days.map((day) => ({ date: day.date, status: dayStatusLabel[day.status] }))}
        active={date}
        today={today}
        basePath="/outlet/revenue"
        label="Tanggal laporan pemasukan"
      />

      {submitted ? (
        <SectionCard title={`Pemasukan ${formatDateKey(date)}`}>
          <p
            role="status"
            className="flex items-start gap-fib-1 rounded-lg bg-emerald-50 p-fib-2 text-sm text-emerald-800"
          >
            <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">Terkirim.</span>
              <span className="flex items-center gap-1 text-xs opacity-80">
                <Lock className="size-3.5" aria-hidden />
                Oleh {submitted.createdBy}, pukul {formatClock(new Date(submitted.createdAt))}.
                Koreksi hanya lewat Super Admin.
              </span>
            </span>
          </p>
          <dl className="grid grid-cols-[1fr_auto] gap-y-fib-1 text-sm">
            <dt className="text-muted-foreground">Tunai</dt>
            <dd className="text-right">{formatRupiah(Number(submitted.cash))}</dd>
            <dt className="text-muted-foreground">QRIS</dt>
            <dd className="text-right">{formatRupiah(Number(submitted.qris))}</dd>
            <dt className="text-muted-foreground">GoFood</dt>
            <dd className="text-right">{formatRupiah(Number(submitted.gofood ?? 0))}</dd>
            <dt className="text-muted-foreground">GrabFood</dt>
            <dd className="text-right">{formatRupiah(Number(submitted.grabfood ?? 0))}</dd>
            <dt className="text-muted-foreground">ShopeeFood</dt>
            <dd className="text-right">{formatRupiah(Number(submitted.shopeefood ?? 0))}</dd>
            <dt className="border-t pt-fib-1 font-semibold">Total</dt>
            <dd className="border-t pt-fib-1 text-right font-semibold">
              {formatRupiah(Number(submitted.total))}
            </dd>
          </dl>
        </SectionCard>
      ) : (
        <>
          {holiday ? (
            <p
              role="status"
              className="flex items-start gap-fib-1 rounded-lg bg-zinc-100 p-fib-2 text-sm text-zinc-800"
            >
              <CalendarOff className="mt-0.5 size-5 shrink-0" aria-hidden />
              {formatDateKey(date)} ditandai libur. Bila cabang ternyata buka, isi dan kirim laporan
              seperti biasa; status libur akan dibatalkan.
            </p>
          ) : null}
          {late ? (
            <p className="flex items-start gap-fib-1 rounded-lg bg-amber-50 p-fib-2 text-sm text-amber-800">
              <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
              Anda mengisi untuk kemarin. Isian ini dicatat sebagai isian terlambat.
            </p>
          ) : null}
          <SectionCard title={`Pemasukan ${formatDateKey(date)}`}>
            <div className="grid gap-fib-2 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Tunai" htmlFor="revenue-cash">
                <MoneyInput id="revenue-cash" value={cash} onChange={setCash} disabled={pending} />
              </Field>
              <Field label="QRIS" htmlFor="revenue-qris">
                <MoneyInput id="revenue-qris" value={qris} onChange={setQris} disabled={pending} />
              </Field>
              <Field label="GoFood" htmlFor="revenue-gofood">
                <MoneyInput
                  id="revenue-gofood"
                  value={gofood}
                  onChange={setGofood}
                  disabled={pending}
                />
              </Field>
              <Field label="GrabFood" htmlFor="revenue-grabfood">
                <MoneyInput
                  id="revenue-grabfood"
                  value={grabfood}
                  onChange={setGrabfood}
                  disabled={pending}
                />
              </Field>
              <Field label="ShopeeFood" htmlFor="revenue-shopeefood">
                <MoneyInput
                  id="revenue-shopeefood"
                  value={shopeefood}
                  onChange={setShopeefood}
                  disabled={pending}
                />
              </Field>
            </div>
            <div className="flex items-center justify-between border-t pt-fib-2">
              <span className="font-semibold">Total</span>
              <span className="text-lg font-semibold" aria-live="polite">
                {formatRupiah(total)}
              </span>
            </div>
          </SectionCard>
          <FormError message={error} />
          <div className="sticky bottom-[5.25rem] z-20 flex flex-col gap-fib-1 rounded-xl bg-card p-fib-1 shadow-lg ring-1 ring-black/10 sm:flex-row sm:items-center sm:justify-between lg:bottom-fib-2">
            <p className="px-fib-1 text-xs text-muted-foreground">
              Salin total pemasukan dari laporan kasir. Laporan hanya dikirim sekali sehari untuk
              satu cabang.
            </p>
            <Button
              className="h-11 px-fib-3"
              disabled={pending}
              onClick={() => setConfirming(true)}
            >
              {pending ? "Mengirim..." : "Kirim laporan"}
            </Button>
          </div>
        </>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {total === 0 ? "Total pemasukan hari ini Rp0. Yakin?" : "Kirim laporan pemasukan?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Total {formatRupiah(total)} untuk {formatDateKey(date)}. Setelah dikirim, laporan
              tidak bisa diubah lagi.
              {holiday ? " Status libur tanggal ini akan dibatalkan." : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button onClick={send}>Ya, kirim</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
