import { PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { headCell, bodyCell } from "@/components/shared/table-styles";
import { MonthForm } from "@/features/finance/components/month-form";
import { RevenueCorrectionButton } from "@/features/revenue/components/revenue-correction";
import { formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getRevenueRecap } from "@/server/dto/revenues";
import { monthFromParam, todayKey } from "@/server/time";

// Rekap pemasukan bulanan per outlet (spesifikasi 5.3 tab Pemasukan dan 6.5): total bulan, total per
// sumber, dan per tanggal yang punya data. Koreksi wajib alasan.
export async function RevenueRecap({
  searchParams,
}: {
  searchParams: PageProps<"/super/finance/revenue">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const { month, from, to, label } = monthFromParam(params.month);
  const today = todayKey();
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const recaps = await Promise.all(
    outlets.map(async (outlet) => ({
      outlet,
      recap: await getRevenueRecap(db, user, outlet.id, { from, to }),
    })),
  );

  return (
    <>
      <PageHeader title={`Pemasukan Harian ${label}`}>
        <MonthForm action="/super/finance/revenue" month={month} />
      </PageHeader>

      <div className="grid grid-cols-1 items-start gap-fib-3 xl:grid-cols-2">
        {recaps.map(({ outlet, recap }) => {
          const days = recap.days.filter((day) => day.revenue !== null).reverse();
          return (
            <SectionCard
              key={outlet.id}
              title={`${outlet.name} · total ${formatRupiah(Number(recap.totals.total))}`}
              action={
                <RevenueCorrectionButton
                  warehouseId={outlet.id}
                  outletName={outlet.name}
                  date={null}
                  cash={null}
                  qris={null}
                  today={to < today ? to : today}
                  label="Koreksi tanggal lain"
                />
              }
            >
              <p className="-mt-fib-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                <span>Tunai {formatRupiah(Number(recap.totals.cash))}</span>
                <span>·</span>
                <span>QRIS {formatRupiah(Number(recap.totals.qris))}</span>
                <span>·</span>
                <span>GoFood {formatRupiah(Number(recap.totals.gofood))}</span>
                <span>·</span>
                <span>GrabFood {formatRupiah(Number(recap.totals.grabfood))}</span>
                <span>·</span>
                <span>ShopeeFood {formatRupiah(Number(recap.totals.shopeefood))}</span>
              </p>
              {days.length === 0 ? (
                <p className="rounded-lg border border-dashed p-fib-2 text-sm text-muted-foreground">
                  Belum ada laporan pemasukan {label}.
                </p>
              ) : (
                <div className="relative -mx-fib-2 overflow-x-auto px-fib-2 sm:mx-0 sm:px-0">
                  <table className="w-full min-w-[48rem] table-fixed border-collapse">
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
                          GoFood
                        </th>
                        <th scope="col" className={cn(headCell, "text-right")}>
                          GrabFood
                        </th>
                        <th scope="col" className={cn(headCell, "text-right")}>
                          ShopeeFood
                        </th>
                        <th scope="col" className={cn(headCell, "text-right")}>
                          Total
                        </th>
                        <th scope="col" className={cn(headCell, "w-20 text-right")}>
                          <span className="sr-only">Tindakan</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {days.map((day) => (
                        <tr key={day.date} className="border-b last:border-0">
                          <td className={bodyCell}>{formatDateKey(day.date)}</td>
                          <td className={cn(bodyCell, "text-right")}>
                            {formatRupiah(Number(day.revenue!.cash))}
                          </td>
                          <td className={cn(bodyCell, "text-right")}>
                            {formatRupiah(Number(day.revenue!.qris))}
                          </td>
                          <td className={cn(bodyCell, "text-right")}>
                            {formatRupiah(Number(day.revenue!.gofood ?? 0))}
                          </td>
                          <td className={cn(bodyCell, "text-right")}>
                            {formatRupiah(Number(day.revenue!.grabfood ?? 0))}
                          </td>
                          <td className={cn(bodyCell, "text-right")}>
                            {formatRupiah(Number(day.revenue!.shopeefood ?? 0))}
                          </td>
                          <td className={cn(bodyCell, "text-right font-medium")}>
                            {formatRupiah(Number(day.revenue!.total))}
                          </td>
                          <td className={cn(bodyCell, "text-right")}>
                            <RevenueCorrectionButton
                              warehouseId={outlet.id}
                              outletName={outlet.name}
                              date={day.date}
                              cash={Number(day.revenue!.cash)}
                              qris={Number(day.revenue!.qris)}
                              gofood={Number(day.revenue!.gofood ?? 0)}
                              grabfood={Number(day.revenue!.grabfood ?? 0)}
                              shopeefood={Number(day.revenue!.shopeefood ?? 0)}
                              today={today}
                              label="Koreksi"
                              variant="ghost"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          );
        })}
      </div>
    </>
  );
}
