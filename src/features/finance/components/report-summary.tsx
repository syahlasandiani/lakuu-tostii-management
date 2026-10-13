import { TriangleAlert } from "lucide-react";

import { cardClass } from "@/components/shared/section-card";
import type { Money } from "@/features/finance/types";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

type ReportSummaryProps = {
  cash: number;
  qris: number;
  delivery: number;
  income: number;
  expenses: number;
  expectedDeposit: number;
  // Setor tunai yang diketik karyawan, untuk dibandingkan dengan hitungan.
  enteredDeposit: Money;
  className?: string;
};

function Line({
  label,
  value,
  strong,
  total,
}: {
  label: string;
  value: string;
  strong?: boolean;
  // Nama total untuk pengujian dan pembaca layar.
  total?: string;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-fib-2", strong && "font-semibold")}>
      <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
      <dd data-total={total}>{value}</dd>
    </div>
  );
}

// Ringkasan berbentuk struk: hitungannya ditulis baris demi baris supaya mudah diikuti.
export function ReportSummary({
  cash,
  qris,
  delivery,
  income,
  expenses,
  expectedDeposit,
  enteredDeposit,
  className,
}: ReportSummaryProps) {
  const mismatch = enteredDeposit !== null && enteredDeposit !== expectedDeposit;

  return (
    <section
      aria-label="Ringkasan hari ini"
      className={cn(cardClass, "flex flex-col gap-fib-3 p-fib-2 sm:p-fib-3", className)}
    >
      <h2 className="text-lg">Ringkasan hari ini</h2>

      <dl className="flex flex-col gap-fib-1 text-sm">
        <Line label="Tunai" value={formatRupiah(cash)} />
        <Line label="QRIS" value={formatRupiah(qris)} />
        <Line label="Pesanan online" value={formatRupiah(delivery)} />
        <div className="border-t pt-fib-1">
          <Line label="Total pemasukan" value={formatRupiah(income)} strong total="income" />
        </div>
      </dl>

      <dl className="flex flex-col gap-fib-1 border-t pt-fib-3 text-sm">
        <Line label="Total pengeluaran" value={formatRupiah(expenses)} strong total="expenses" />
      </dl>

      <div className="flex flex-col gap-fib-1 rounded-lg bg-cream p-fib-2">
        <dl className="text-sm">
          <Line
            label="Tunai yang disetor"
            value={formatRupiah(expectedDeposit)}
            strong
            total="deposit"
          />
        </dl>
        <p className="text-xs text-muted-foreground">
          Tunai {formatRupiah(cash)} dikurangi pengeluaran {formatRupiah(expenses)}
        </p>
        {mismatch ? (
          <p className="flex items-start gap-1.5 text-xs text-amber-700">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Setor tunai yang diisi {formatRupiah(enteredDeposit)}, berbeda dari hitungan ini.
          </p>
        ) : null}
      </div>
    </section>
  );
}
