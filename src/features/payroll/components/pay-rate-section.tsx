"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { MoneyInput } from "@/components/shared/money-input";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addPayRateAction } from "@/features/attendance/actions";
import { formatDateKey, formatRupiah } from "@/lib/format";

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

// Tarif gaji bertanggal berlaku (KF-33). Tarif baru menambah baris; yang lama tetap dipakai
// untuk tanggal sebelumnya.
export function PayRateSection({ rates, today }: { rates: Rate[]; today: string }) {
  const [open, setOpen] = useState(false);
  const latest = rates[0];
  const [values, setValues] = useState<Record<string, number | null>>({});

  return (
    <SectionCard
      title="Tarif gaji"
      action={
        <Button
          variant="outline"
          className="h-11 px-fib-2"
          onClick={() => {
            setValues(
              Object.fromEntries(
                fields.map((field) => [field.name, latest ? Number(latest[field.name]) : null]),
              ),
            );
            setOpen(true);
          }}
        >
          <Plus aria-hidden />
          Tambah tarif
        </Button>
      }
    >
      {rates.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Belum ada tarif. Upah dan insentif dihitung Rp0 sampai tarif diisi.
        </p>
      ) : (
        <ul className="flex flex-col">
          {rates.map((rate, index) => (
            <li
              key={rate.effectiveFrom}
              className="flex flex-col gap-1 border-b py-fib-2 text-sm last:border-0"
            >
              <span className="font-medium">
                Berlaku mulai {formatDateKey(rate.effectiveFrom)}
                {index === 0 ? " (terbaru)" : ""}
              </span>
              <span className="text-muted-foreground">
                Tetap {formatRupiah(Number(rate.permanentRate))}/jam · Magang{" "}
                {formatRupiah(Number(rate.internRate))}/jam · Insentif{" "}
                {formatRupiah(Number(rate.incentive))} bila pemasukan ≥{" "}
                {formatRupiah(Number(rate.incentiveThreshold))}
              </span>
            </li>
          ))}
        </ul>
      )}

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Tambah tarif gaji"
        description="Berlaku untuk absensi mulai tanggal ini. Tarif lama tetap dipakai untuk tanggal sebelumnya."
        action={addPayRateAction}
        submitLabel="Simpan tarif"
        successMessage="Tarif baru disimpan."
      >
        <Field label="Berlaku mulai" htmlFor="rate-from">
          <Input
            id="rate-from"
            name="effectiveFrom"
            type="date"
            defaultValue={today}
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
    </SectionCard>
  );
}
