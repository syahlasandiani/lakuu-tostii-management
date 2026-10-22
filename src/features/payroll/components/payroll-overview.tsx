import Link from "next/link";
import { BadgeDollarSign, Clock, Gift } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { pillTabClass } from "@/components/shared/pill-tab";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { MonthForm } from "@/features/finance/components/month-form";
import { employeeTypeLabel } from "@/features/payroll/labels";
import { formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { computePayroll, listIncentiveDays, listPayRates } from "@/server/services/payroll";
import { monthFromParam } from "@/server/time";

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[3.4375rem] px-fib-2 text-sm";

// Rekap gaji bulanan per karyawan (spesifikasi 3.12 dan 5.3 tab Gaji). Dihitung, tidak disimpan.
// Tarif gaji diatur di halaman Karyawan.
export async function PayrollOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/finance/payroll">["searchParams"];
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
  const [rows, rates, incentiveDays] = await Promise.all([
    computePayroll(db, user, { from, to, warehouseId: outlet?.id }),
    listPayRates(db, user),
    listIncentiveDays(db, user, { from, to, warehouseId: outlet?.id }),
  ]);
  const sum = (key: "wage" | "incentive" | "total") =>
    rows.reduce((total, row) => total + Number(row[key]), 0);
  const hours = rows.reduce((total, row) => total + row.hours, 0);
  const linkFor = (warehouse: string | null) =>
    `/super/finance/payroll?${new URLSearchParams({ month, ...(warehouse ? { warehouse } : {}) })}`;
  // Tarif yang berlaku di akhir bulan yang dilihat.
  const rate = rates.find((row) => row.effectiveFrom <= to) ?? null;

  return (
    <>
      <PageHeader
        title={`Gaji ${label}`}
        description={
          rate
            ? `Tarif berlaku: tetap ${formatRupiah(Number(rate.permanentRate))}/jam, magang ${formatRupiah(Number(rate.internRate))}/jam, insentif ${formatRupiah(Number(rate.incentive))} bila pemasukan ≥ ${formatRupiah(Number(rate.incentiveThreshold))}. Ubah tarif di halaman Karyawan.`
            : "Belum ada tarif gaji. Tambahkan di halaman Karyawan."
        }
      />

      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-end lg:justify-between">
        <nav aria-label="Pilih outlet" className="flex flex-wrap gap-fib-1">
          <Link href={linkFor(null)} className={pillTabClass(outlet === null)}>
            Semua outlet
          </Link>
          {outlets.map((item) => (
            <Link
              key={item.id}
              href={linkFor(String(item.id))}
              aria-current={outlet?.id === item.id ? "page" : undefined}
              className={pillTabClass(outlet?.id === item.id)}
            >
              {item.name}
            </Link>
          ))}
        </nav>
        <MonthForm
          action="/super/finance/payroll"
          month={month}
          hidden={outlet ? { warehouse: String(outlet.id) } : undefined}
        />
      </div>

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
          footer={
            <p className="text-xs text-muted-foreground">Karyawan tetap, pemasukan tercapai</p>
          }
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
          <p className="text-sm text-muted-foreground">Belum ada karyawan.</p>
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
                        href={`/super/employees/${row.employeeId}?month=${month}`}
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

      <SectionCard title="Hari dengan insentif">
        {incentiveDays.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada insentif {label}. Insentif muncul untuk karyawan tetap yang masuk pada hari
            pemasukan outletnya mencapai batas.
          </p>
        ) : (
          <ul className="flex flex-col">
            {incentiveDays.map((day) => (
              <li
                key={`${day.outlet}:${day.date}`}
                className="flex flex-wrap justify-between gap-x-fib-2 gap-y-1 border-b py-fib-1 text-sm last:border-0"
              >
                <span>
                  {formatDateKey(day.date)} · {day.outlet} · pemasukan{" "}
                  {formatRupiah(Number(day.revenue))} · {day.people} karyawan tetap
                </span>
                <span className="font-medium tabular-nums">{formatRupiah(Number(day.amount))}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
