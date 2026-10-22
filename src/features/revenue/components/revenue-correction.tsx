"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { MoneyInput } from "@/components/shared/money-input";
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
import { correctRevenueAction } from "@/features/revenue/actions";
import { formatDateKey, formatRupiah } from "@/lib/format";

type RevenueCorrectionProps = {
  warehouseId: number;
  outletName: string;
  // Tanggal baris yang dikoreksi. Kosong: tanggal dipilih di dalam modal.
  date: string | null;
  cash: number | null;
  qris: number | null;
  today: string;
  label: string;
  variant?: "outline" | "ghost";
};

// Koreksi pemasukan oleh Super Admin (spesifikasi 3.10), alasan wajib. Bisa juga mengisi tanggal yang
// belum dikirim karyawan.
export function RevenueCorrectionButton({
  warehouseId,
  outletName,
  today,
  label,
  variant = "outline",
  ...initial
}: RevenueCorrectionProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant={variant}
        className={variant === "ghost" ? "h-9 px-fib-1 text-primary" : "h-11 px-fib-2"}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto p-fib-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">
              {initial.date
                ? `Koreksi pemasukan ${outletName} ${formatDateKey(initial.date)}`
                : `Isi atau koreksi pemasukan ${outletName}`}
            </DialogTitle>
            <DialogDescription>
              Tulis alasan singkat. Perubahan ini tercatat di log.
            </DialogDescription>
          </DialogHeader>
          {/* Dipasang ulang setiap dibuka supaya isian lama tidak tersisa. */}
          {open ? (
            <CorrectionForm
              warehouseId={warehouseId}
              today={today}
              initial={initial}
              onDone={() => setOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function CorrectionForm({
  warehouseId,
  today,
  initial,
  onDone,
}: {
  warehouseId: number;
  today: string;
  initial: Pick<RevenueCorrectionProps, "date" | "cash" | "qris">;
  onDone: () => void;
}) {
  const [date, setDate] = useState(initial.date ?? today);
  const [cash, setCash] = useState(initial.cash);
  const [qris, setQris] = useState(initial.qris);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Total Rp0 setelah koreksi butuh konfirmasi (spesifikasi 3.10).
  const [confirmZero, setConfirmZero] = useState(false);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await correctRevenueAction({
        warehouseId,
        date,
        cash: String(cash ?? 0),
        qris: String(qris ?? 0),
        reason,
        confirmZero,
      });
      if (result.ok) {
        toast.success("Pemasukan dikoreksi.");
        onDone();
      } else if (result.code === "CONFIRM_ZERO_REVENUE") {
        setConfirmZero(true);
      } else setError(result.message);
    });
  }

  return (
    <div className="flex flex-col gap-fib-3">
      {initial.date ? null : (
        <Field label="Tanggal" htmlFor="correct-revenue-date">
          <Input
            id="correct-revenue-date"
            type="date"
            value={date}
            max={today}
            onChange={(event) => setDate(event.target.value)}
            className="h-11"
          />
        </Field>
      )}
      <div className="grid gap-fib-2 sm:grid-cols-2">
        <Field label="Tunai" htmlFor="correct-cash">
          <MoneyInput id="correct-cash" value={cash} onChange={setCash} disabled={pending} />
        </Field>
        <Field label="QRIS" htmlFor="correct-qris">
          <MoneyInput id="correct-qris" value={qris} onChange={setQris} disabled={pending} />
        </Field>
      </div>
      <p className="text-sm text-muted-foreground">
        Total {formatRupiah((cash ?? 0) + (qris ?? 0))}
      </p>
      <Field label="Alasan" htmlFor="correct-revenue-reason">
        <Input
          id="correct-revenue-reason"
          value={reason}
          maxLength={300}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Contoh: salah ketik QRIS"
          autoComplete="off"
          className="h-11"
        />
      </Field>
      {confirmZero ? (
        <p role="alert" className="rounded-lg bg-amber-50 p-fib-2 text-sm text-amber-900">
          Total pemasukan hari ini Rp0. Yakin? Tekan simpan sekali lagi untuk melanjutkan.
        </p>
      ) : null}
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" className="h-11 px-fib-2" onClick={onDone}>
          Batal
        </Button>
        <Button
          className="h-11 px-fib-3"
          disabled={pending || reason.trim().length < 3 || date === ""}
          onClick={save}
        >
          {pending ? "Menyimpan..." : confirmZero ? "Ya, simpan Rp0" : "Simpan koreksi"}
        </Button>
      </DialogFooter>
    </div>
  );
}
