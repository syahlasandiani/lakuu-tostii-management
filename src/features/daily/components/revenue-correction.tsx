"use client";

import { useState, useTransition } from "react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { MoneyInput } from "@/components/shared/money-input";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { correctRevenueAction } from "@/features/revenue/actions";
import { formatRupiah } from "@/lib/format";

type RevenueCorrectionProps = {
  warehouseId: number;
  date: string;
  cash: number | null;
  qris: number | null;
};

// Koreksi pemasukan oleh Super Admin, alasan wajib. Bisa juga mengisi tanggal yang belum dikirim.
export function RevenueCorrection({ warehouseId, date, ...initial }: RevenueCorrectionProps) {
  const [cash, setCash] = useState(initial.cash);
  const [qris, setQris] = useState(initial.qris);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const changed = cash !== initial.cash || qris !== initial.qris;

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await correctRevenueAction({
        warehouseId,
        date,
        cash: String(cash ?? 0),
        qris: String(qris ?? 0),
        reason,
      });
      if (!result.ok) setMessage({ ok: false, text: result.message });
      else {
        setReason("");
        setMessage({
          ok: true,
          text: result.data.changed ? "Pemasukan dikoreksi." : "Tidak ada perubahan.",
        });
      }
    });
  }

  return (
    <SectionCard
      title="Pemasukan"
      action={
        <p className="text-sm text-muted-foreground">
          Total {formatRupiah((cash ?? 0) + (qris ?? 0))}
        </p>
      }
    >
      <div className="grid gap-fib-2 sm:grid-cols-2">
        <Field label="Tunai" htmlFor="correct-cash">
          <MoneyInput id="correct-cash" value={cash} onChange={setCash} disabled={pending} />
        </Field>
        <Field label="QRIS" htmlFor="correct-qris">
          <MoneyInput id="correct-qris" value={qris} onChange={setQris} disabled={pending} />
        </Field>
      </div>
      <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-end">
        <Field label="Alasan koreksi" htmlFor="correct-revenue-reason">
          <Input
            id="correct-revenue-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Contoh: salah ketik QRIS"
            autoComplete="off"
            className="h-11 sm:w-80"
          />
        </Field>
        <Button
          className="h-11 px-fib-3"
          disabled={pending || !changed || reason.trim().length < 3}
          onClick={save}
        >
          {pending ? "Menyimpan..." : "Simpan koreksi pemasukan"}
        </Button>
      </div>
      {message?.ok ? (
        <p role="status" className="text-sm text-emerald-700">
          {message.text}
        </p>
      ) : (
        <FormError message={message?.text} />
      )}
    </SectionCard>
  );
}
