import Link from "next/link";
import { Banknote, QrCode, Wallet } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { RevenueChart } from "@/features/revenue/components/revenue-chart";
import { formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getRevenueRecap } from "@/server/dto/revenues";
import { monthFromParam } from "@/server/time";

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[3.4375rem] px-fib-2 text-sm";

// Rekap pemasukan per outlet per bulan (KF-43): per tanggal per sumber, dan total bulan.
export async function RevenueRecap({
  searchParams,
}: {
  searchParams: PageProps<"/super/revenue">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const { month, from, to, label } = monthFromParam(params.month);
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const outlet = outlets.find((item) => String(item.id) === params.warehouse) ?? outlets[0];
  const recap = await getRevenueRecap(db, user, outlet.id, { from, to });
  const chart = recap.days.map((day) => ({
    label: formatDateKey(day.date).replace(/ \d{4}$/, ""),
    value: Number(day.revenue?.total ?? 0),
  }));

  return (
    <>
      <PageHeader title={`Pemasukan ${outlet.name}`} description={label}>
        <WarehouseTabs
          warehouses={outlets.map((item) => ({ key: String(item.id), name: item.name }))}
          active={String(outlet.id)}
          basePath="/super/revenue"
          query={{ month }}
        />
      </PageHeader>

      <section aria-label="Total bulan ini" className="grid gap-fib-2 sm:grid-cols-3">
        <StatCard
          label="Tunai"
          value={formatRupiah(Number(recap.totals.cash))}
          icon={Banknote}
          footer={<p className="text-xs text-muted-foreground">{label}</p>}
        />
        <StatCard
          label="QRIS"
          value={formatRupiah(Number(recap.totals.qris))}
          icon={QrCode}
          footer={<p className="text-xs text-muted-foreground">{label}</p>}
        />
        <StatCard
          label="Total"
          value={formatRupiah(Number(recap.totals.total))}
          icon={Wallet}
          footer={<p className="text-xs text-muted-foreground">{label}</p>}
        />
      </section>

      <SectionCard
        title="Pemasukan per hari"
        action={
          <form className="flex items-end gap-fib-1" action="/super/revenue">
            <input type="hidden" name="warehouse" value={outlet.id} />
            <input
              type="month"
              name="month"
              aria-label="Bulan"
              defaultValue={month}
              className="h-11 rounded-lg border border-input bg-card px-fib-2 text-sm shadow-xs"
            />
            <button
              type="submit"
              className="h-11 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
            >
              Tampilkan
            </button>
          </form>
        }
      >
        {chart.length > 1 ? <RevenueChart data={chart} /> : null}
        <div className="relative -mx-fib-2 overflow-x-auto px-fib-2 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[34rem] table-fixed border-collapse">
            <thead>
              <tr className="bg-surface">
                <th scope="col" className={headCell}>
                  Tanggal
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  Tunai
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  QRIS
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  Total
                </th>
                <th scope="col" className={cn(headCell, "w-24 text-right")}>
                  <span className="sr-only">Tindakan</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {[...recap.days].reverse().map((day) => (
                <tr key={day.date} className="border-b last:border-0">
                  <td className={bodyCell}>{formatDateKey(day.date)}</td>
                  {day.revenue ? (
                    <>
                      <td className={cn(bodyCell, "text-right")}>
                        {formatRupiah(Number(day.revenue.cash))}
                      </td>
                      <td className={cn(bodyCell, "text-right")}>
                        {formatRupiah(Number(day.revenue.qris))}
                      </td>
                      <td className={cn(bodyCell, "text-right font-medium")}>
                        {formatRupiah(Number(day.revenue.total))}
                      </td>
                    </>
                  ) : (
                    <td colSpan={3} className={cn(bodyCell, "text-right text-muted-foreground")}>
                      {day.status === "holiday" ? "Libur" : "Belum dikirim"}
                    </td>
                  )}
                  <td className={cn(bodyCell, "text-right")}>
                    <Link
                      href={`/super/daily?warehouse=${outlet.id}&date=${day.date}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Koreksi
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-surface font-semibold">
                <td className={cn(bodyCell, "rounded-l-lg")}>Total {label}</td>
                <td className={cn(bodyCell, "text-right")}>
                  {formatRupiah(Number(recap.totals.cash))}
                </td>
                <td className={cn(bodyCell, "text-right")}>
                  {formatRupiah(Number(recap.totals.qris))}
                </td>
                <td className={cn(bodyCell, "text-right")}>
                  {formatRupiah(Number(recap.totals.total))}
                </td>
                <td className={cn(bodyCell, "rounded-r-lg")} />
              </tr>
            </tfoot>
          </table>
        </div>
      </SectionCard>
    </>
  );
}
