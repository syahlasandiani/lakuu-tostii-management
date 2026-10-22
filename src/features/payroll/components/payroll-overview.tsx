import Link from "next/link";
import { BadgeDollarSign, Clock, Gift, Users } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { FinanceTabs } from "@/features/finance/components/finance-tabs";
import { MonthForm } from "@/features/finance/components/month-form";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { PayRateSection } from "@/features/payroll/components/pay-rate-section";
import { employeeTypeLabel } from "@/features/payroll/labels";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { computePayroll, listPayRates } from "@/server/services/payroll";
import { monthFromParam, todayKey } from "@/server/time";

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[3.4375rem] px-fib-2 text-sm";

// Rekap gaji bulanan per karyawan (spesifikasi KF-46). Dihitung, tidak disimpan.
export async function PayrollOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/payroll">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const { month, from, to, label } = monthFromParam(params.month);
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const outlet = outlets.find((item) => String(item.id) === params.warehouse) ?? null;
  const [rows, rates] = await Promise.all([
    computePayroll(db, user, { from, to, warehouseId: outlet?.id }),
    listPayRates(db, user),
  ]);
  const sum = (key: "wage" | "incentive" | "total") =>
    rows.reduce((total, row) => total + Number(row[key]), 0);
  const hours = rows.reduce((total, row) => total + row.hours, 0);

  return (
    <>
      <PageHeader
        title="Laporan Keuangan"
        description={`Gaji · ${outlet?.name ?? "Semua Outlet"} · ${label}`}
      />
      <FinanceTabs active="/super/payroll" month={month} />

      <MonthForm
        action="/super/payroll"
        month={month}
        outlet={{ options: outlets, value: outlet ? String(outlet.id) : "", allowAll: true }}
      />

      <section aria-label="Total gaji" className="grid gap-fib-2 sm:grid-cols-3">
        <StatCard
          label="Upah"
          value={formatRupiah(sum("wage"))}
          icon={Clock}
          footer={<p className="text-xs text-muted-foreground">{hours} jam kerja</p>}
        />
        <StatCard
          label="Insentif"
          value={formatRupiah(sum("incentive"))}
          icon={Gift}
          footer={<p className="text-xs text-muted-foreground">Karyawan tetap, omset tercapai</p>}
        />
        <StatCard
          label="Total gaji"
          value={formatRupiah(sum("total"))}
          icon={BadgeDollarSign}
          footer={<p className="text-xs text-muted-foreground">{rows.length} karyawan</p>}
        />
      </section>

      <SectionCard title="Rincian per karyawan">
        {rows.length === 0 ? (
          <EmptyState
            plain
            icon={Users}
            title="Belum ada karyawan"
            description="Tambahkan karyawan di Data Master, Karyawan."
          />
        ) : (
          <div className="relative -mx-fib-2 overflow-x-auto px-fib-2 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[46rem] border-collapse">
              <thead>
                <tr className="bg-surface">
                  <th scope="col" className={headCell}>
                    Karyawan
                  </th>
                  <th scope="col" className={headCell}>
                    Tipe
                  </th>
                  <th scope="col" className={cn(headCell, "text-right")}>
                    Hari
                  </th>
                  <th scope="col" className={cn(headCell, "text-right")}>
                    Jam
                  </th>
                  <th scope="col" className={cn(headCell, "text-right")}>
                    Upah
                  </th>
                  <th scope="col" className={cn(headCell, "text-right")}>
                    Insentif
                  </th>
                  <th scope="col" className={cn(headCell, "text-right")}>
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.employeeId} className="border-b last:border-0">
                    <td className={bodyCell}>
                      <Link
                        href={`/super/master/employees/${row.employeeId}?month=${month}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {row.name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {row.outlet}
                        {row.status === "inactive" ? " · nonaktif" : ""}
                      </span>
                      {row.openDays > 0 ? (
                        <span className="block text-xs font-medium text-amber-700">
                          {row.openDays} absen belum pulang
                        </span>
                      ) : null}
                    </td>
                    <td className={bodyCell}>{employeeTypeLabel[row.type]}</td>
                    <td className={cn(bodyCell, "text-right")}>{row.daysWorked}</td>
                    <td className={cn(bodyCell, "text-right")}>{row.hours}</td>
                    <td className={cn(bodyCell, "text-right")}>{formatRupiah(Number(row.wage))}</td>
                    <td className={cn(bodyCell, "text-right")}>
                      {formatRupiah(Number(row.incentive))}
                      <span className="block text-xs text-muted-foreground">
                        {row.incentiveDays} hari
                      </span>
                    </td>
                    <td className={cn(bodyCell, "text-right font-semibold")}>
                      {formatRupiah(Number(row.total))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <PayRateSection rates={rates} today={todayKey()} />
    </>
  );
}
