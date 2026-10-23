import { Download, Lock, TriangleAlert } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { CloseMonthButton } from "@/features/finance/components/close-month-button";
import { MonthForm } from "@/features/finance/components/month-form";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getFinalReport } from "@/server/services/periods";
import { computeProfitLossAll, type ProfitLoss } from "@/server/services/profit-loss";
import { monthFromParam, todayKey } from "@/server/time";

// Total biaya = gaji + insentif + operasional (spesifikasi 3.15).
const totalCosts = (report: ProfitLoss) =>
  String(Number(report.wages) + Number(report.incentives) + Number(report.operating.total));

const lines: {
  label: string;
  pick: (report: ProfitLoss) => string;
  strong?: boolean;
  minus?: boolean;
}[] = [
  { label: "Tunai", pick: (r) => r.revenue.cash },
  { label: "QRIS", pick: (r) => r.revenue.qris },
  { label: "Pemasukan", pick: (r) => r.revenue.total, strong: true },
  { label: "Bahan terpakai", pick: (r) => r.materials, minus: true },
  { label: "Laba kotor", pick: (r) => r.grossProfit, strong: true },
  { label: "Gaji", pick: (r) => r.wages, minus: true },
  { label: "Insentif", pick: (r) => r.incentives, minus: true },
  { label: "Listrik", pick: (r) => r.operating.byCategory.electricity, minus: true },
  { label: "Iuran", pick: (r) => r.operating.byCategory.dues, minus: true },
  { label: "Internet", pick: (r) => r.operating.byCategory.internet, minus: true },
  { label: "Lain-lain", pick: (r) => r.operating.byCategory.other, minus: true },
  { label: "Total biaya", pick: totalCosts, strong: true, minus: true },
  { label: "Laba bersih", pick: (r) => r.netProfit, strong: true },
];

// Laba rugi per outlet per bulan (KF-40), akhiri bulan (KF-41), dan ekspor Excel (KF-42).
// Spesifikasi 5.3: nilai pengurang ditulis dalam kurung, misalnya (Rp128.500); negatif merah.
function amountText(line: { minus?: boolean }, value: number) {
  return line.minus && value !== 0 ? `(${formatRupiah(value)})` : formatRupiah(value);
}
function amountTone(line: { minus?: boolean }, value: number) {
  return !line.minus && value < 0 ? "text-destructive" : undefined;
}

export async function ProfitLossOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/finance/profit-loss">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const { month, to, label } = monthFromParam(params.month);
  const final = await getFinalReport(db, user, month);
  const data = final?.report ?? (await computeProfitLossAll(db, user, month));
  const canClose = !final && todayKey() >= to;
  const total = (pick: (report: ProfitLoss) => string) =>
    data.reports.reduce((sum, report) => sum + Number(pick(report)), 0);
  const missing = data.reports.flatMap((report) =>
    report.missingPrices.map((name) => `${report.outlet}: ${name}`),
  );

  return (
    <>
      <PageHeader title={`Laba Rugi ${label}`}>
        <MonthForm action="/super/finance/profit-loss" month={month} />
      </PageHeader>

      <SectionCard>
        <div className="flex flex-col gap-fib-2 md:flex-row md:items-center md:justify-between">
          {final ? (
            <p className="flex items-start gap-fib-1 text-sm">
              <Lock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span>
                <span className="font-medium">Laporan final.</span> Bulan ini sudah diakhiri
                {final.closedBy ? ` oleh ${final.closedBy}` : ""}
                {final.closedAt ? `, ${formatDateTime(new Date(final.closedAt))}` : ""}. Data bulan
                ini terkunci.
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Draf: angka masih bisa berubah sampai bulan diakhiri.
              {canClose ? "" : ` Tombol Akhiri bulan muncul mulai tanggal terakhir ${label}.`}
            </p>
          )}
          <div className="flex flex-wrap gap-fib-1">
            <Button asChild variant="outline" className="h-11 px-fib-2">
              <a href={`/api/export?type=profit-loss&month=${month}`}>
                <Download aria-hidden />
                Unduh Excel
              </a>
            </Button>
            {canClose ? <CloseMonthButton month={month} label={label} /> : null}
          </div>
        </div>
        {missing.length > 0 ? (
          <p className="flex items-start gap-fib-1 rounded-lg bg-amber-50 p-fib-2 text-sm text-amber-800">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            Belum ada harga, jadi dinilai Rp0: {missing.join(", ")}.
          </p>
        ) : null}
      </SectionCard>

      <SectionCard title="Per outlet">
        {/* Di HP: satu kartu per outlet agar tidak perlu menggeser tabel ke samping. */}
        <div className="flex flex-col gap-fib-2 sm:hidden">
          {[
            ...data.reports.map((report) => ({
              key: String(report.warehouseId),
              name: report.outlet,
              value: (line: (typeof lines)[number]) => Number(line.pick(report)),
            })),
            ...(data.reports.length > 1
              ? [
                  {
                    key: "total",
                    name: "Total",
                    value: (line: (typeof lines)[number]) => total(line.pick),
                  },
                ]
              : []),
          ].map((column) => (
            <dl key={column.key} className="flex flex-col rounded-lg border">
              <dt className="border-b bg-surface px-fib-2 py-fib-1 text-sm font-semibold">
                {column.name}
              </dt>
              {lines.map((line) => (
                <dd
                  key={line.label}
                  className={cn(
                    "flex justify-between gap-fib-2 border-b px-fib-2 py-fib-1 text-sm last:border-0",
                    line.strong && "bg-cream/60 font-semibold",
                  )}
                >
                  <span>{line.label}</span>
                  <span className={cn("tabular-nums", amountTone(line, column.value(line)))}>
                    {amountText(line, column.value(line))}
                  </span>
                </dd>
              ))}
            </dl>
          ))}
        </div>
        <div className="relative overflow-x-auto max-sm:hidden">
          <table className="w-full min-w-[40rem] border-collapse">
            <thead>
              <tr className="bg-surface">
                <th
                  scope="col"
                  className="h-[3.4375rem] rounded-l-lg px-fib-2 text-left text-xs font-medium"
                >
                  <span className="sr-only">Pos</span>
                </th>
                {data.reports.map((report) => (
                  <th
                    key={report.warehouseId}
                    scope="col"
                    className="h-[3.4375rem] px-fib-2 text-right text-xs font-medium"
                  >
                    {report.outlet}
                  </th>
                ))}
                <th
                  scope="col"
                  className="h-[3.4375rem] rounded-r-lg px-fib-2 text-right text-xs font-medium"
                >
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr
                  key={line.label}
                  className={cn(
                    "border-b last:border-0",
                    line.strong && "bg-cream/60 font-semibold",
                  )}
                >
                  <th
                    scope="row"
                    className={cn(
                      "h-11 px-fib-2 text-left text-sm whitespace-nowrap",
                      line.strong ? "font-semibold" : "font-normal",
                    )}
                  >
                    {line.label}
                  </th>
                  {data.reports.map((report) => (
                    <td
                      key={report.warehouseId}
                      className={cn(
                        "h-11 px-fib-2 text-right text-sm tabular-nums",
                        amountTone(line, Number(line.pick(report))),
                      )}
                    >
                      {amountText(line, Number(line.pick(report)))}
                    </td>
                  ))}
                  <td
                    className={cn(
                      "h-11 px-fib-2 text-right text-sm tabular-nums",
                      amountTone(line, total(line.pick)),
                    )}
                  >
                    {amountText(line, total(line.pick))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          Cara membaca: laba kotor = pemasukan − bahan terpakai; laba bersih = laba kotor − total
          biaya. Angka dalam kurung adalah pengurang; angka merah berarti rugi. Bahan terpakai =
          barang terpakai dari rekap stok × harga master pada tanggalnya. Gaji dan insentif
          dibebankan ke outlet tempat karyawan terdaftar.
        </p>
      </SectionCard>
    </>
  );
}
