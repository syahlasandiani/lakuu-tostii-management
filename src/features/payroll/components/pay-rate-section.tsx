"use client";

import { useState } from "react";
import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { MoneyInput } from "@/components/shared/money-input";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  addPayRateAction,
  deletePayRateAction,
  updatePayRateAction,
} from "@/features/attendance/actions";
import { formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

type Rate = {
  effectiveFrom: string;
  permanentRate: string;
  internRate: string;
  incentive: string;
  incentiveThreshold: string;
};

const fields = [
  { name: "permanentRate", label: "Tarif per jam karyawan tetap" },
  { name: "internRate", label: "Tarif per jam magang" },
  { name: "incentive", label: "Insentif per hari" },
  { name: "incentiveThreshold", label: "Batas pemasukan outlet untuk insentif" },
] as const;

type Dialog = { kind: "add" } | { kind: "edit"; rate: Rate } | { kind: "delete"; rate: Rate };

function rateSummary(rate: Rate) {
  return `Tetap ${formatRupiah(Number(rate.permanentRate))}/jam · Magang ${formatRupiah(
    Number(rate.internRate),
  )}/jam · Insentif ${formatRupiah(Number(rate.incentive))} bila pemasukan ≥ ${formatRupiah(
    Number(rate.incentiveThreshold),
  )}`;
}

// Tarif gaji bertanggal berlaku (KF-33). Yang tampil utama hanya tarif yang berlaku hari ini;
// tarif lama tetap disimpan karena bulan-bulan sebelumnya dihitung dengan tarif saat itu.
// Tarif yang salah ketik bisa diubah atau dihapus selama belum dipakai di bulan yang diakhiri.
export function PayRateSection({ rates, today }: { rates: Rate[]; today: string }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [values, setValues] = useState<Record<string, number | null>>({});
  const [showHistory, setShowHistory] = useState(false);

  const upcoming = rates.filter((rate) => rate.effectiveFrom > today);
  const current = rates.find((rate) => rate.effectiveFrom <= today) ?? null;
  const history = rates.filter((rate) => rate.effectiveFrom <= today && rate !== current);

  function openForm(next: Dialog & { kind: "add" | "edit" }) {
    const source = next.kind === "edit" ? next.rate : current;
    setValues(
      Object.fromEntries(
        fields.map((field) => [field.name, source ? Number(source[field.name]) : null]),
      ),
    );
    setDialog(next);
  }

  const rowActions = (rate: Rate) => (
    <div className="flex shrink-0 gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="size-9"
        aria-label={`Ubah tarif mulai ${formatDateKey(rate.effectiveFrom)}`}
        onClick={() => openForm({ kind: "edit", rate })}
      >
        <Pencil aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-9 text-destructive hover:text-destructive"
        aria-label={`Hapus tarif mulai ${formatDateKey(rate.effectiveFrom)}`}
        onClick={() => setDialog({ kind: "delete", rate })}
      >
        <Trash2 aria-hidden />
      </Button>
    </div>
  );

  const rateRow = (rate: Rate, badge?: React.ReactNode) => (
    <li
      key={rate.effectiveFrom}
      className="flex items-center justify-between gap-fib-2 border-b py-fib-2 text-sm last:border-0"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-fib-1 font-medium">
          Berlaku mulai {formatDateKey(rate.effectiveFrom)}
          {badge}
        </span>
        <span className="text-muted-foreground">{rateSummary(rate)}</span>
      </div>
      {rowActions(rate)}
    </li>
  );

  const editing = dialog?.kind === "edit" ? dialog.rate : null;

  return (
    <SectionCard
      title="Tarif gaji"
      action={
        <Button
          variant="outline"
          className="h-11 px-fib-2"
          onClick={() => openForm({ kind: "add" })}
        >
          <Plus aria-hidden />
          Tambah tarif
        </Button>
      }
    >
      {rates.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada tarif.</p>
      ) : (
        <>
          <ul className="flex flex-col">
            {upcoming.map((rate) =>
              rateRow(rate, <StatusBadge tone="idle" label="Akan berlaku" />),
            )}
            {current ? rateRow(current, <StatusBadge tone="done" label="Berlaku" />) : null}
          </ul>
          {history.length > 0 ? (
            <div className="flex flex-col">
              <button
                type="button"
                aria-expanded={showHistory}
                onClick={() => setShowHistory((value) => !value)}
                className="flex h-11 items-center gap-fib-1 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                <ChevronDown
                  className={cn("size-4 transition-transform", !showHistory && "-rotate-90")}
                  aria-hidden
                />
                Riwayat tarif ({history.length})
              </button>
              {showHistory ? (
                <ul className="flex flex-col">{history.map((rate) => rateRow(rate))}</ul>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <FormDialog
        // Dipasang ulang setiap kali dibuka, supaya isian kembali ke nilai awal.
        key={editing ? `edit-${editing.effectiveFrom}` : "add"}
        open={dialog?.kind === "add" || dialog?.kind === "edit"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={editing ? "Ubah tarif gaji" : "Tambah tarif gaji"}
        action={editing ? updatePayRateAction : addPayRateAction}
        submitLabel={editing ? "Simpan perubahan" : "Simpan tarif"}
        successMessage={editing ? "Tarif diubah." : "Tarif baru disimpan."}
      >
        {editing ? <input type="hidden" name="originalFrom" value={editing.effectiveFrom} /> : null}
        <Field label="Berlaku mulai" htmlFor="rate-from">
          <Input
            id="rate-from"
            name="effectiveFrom"
            type="date"
            defaultValue={editing?.effectiveFrom ?? today}
            required
            className="h-11"
          />
        </Field>
        {fields.map((field) => (
          <Field key={field.name} label={field.label} htmlFor={`rate-${field.name}`}>
            <MoneyInput
              id={`rate-${field.name}`}
              name={field.name}
              value={values[field.name] ?? null}
              onChange={(value) => setValues((current) => ({ ...current, [field.name]: value }))}
            />
          </Field>
        ))}
      </FormDialog>

      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={
          dialog?.kind === "delete"
            ? `Hapus tarif mulai ${formatDateKey(dialog.rate.effectiveFrom)}?`
            : "Hapus tarif?"
        }
        description="Gaji tanggal-tanggal itu akan dihitung dengan tarif sebelumnya."
        confirmLabel="Hapus"
        destructive
        successMessage="Tarif dihapus."
        onConfirm={() =>
          dialog?.kind === "delete"
            ? deletePayRateAction(dialog.rate.effectiveFrom)
            : Promise.resolve({ ok: true as const, data: undefined })
        }
      />
    </SectionCard>
  );
}
