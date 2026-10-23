import Link from "next/link";
import { Download } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { cardClass } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { Button } from "@/components/ui/button";
import { ExpenseManager } from "@/features/finance/components/expense-manager";
import { MonthForm } from "@/features/finance/components/month-form";
import { expenseCategoryLabel, type ExpenseCategoryKey } from "@/features/finance/labels";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listExpenses } from "@/server/services/expenses";
import { listIncentiveDays } from "@/server/services/payroll";
import { monthFromParam, todayKey } from "@/server/time";

type ExpensesOverviewProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  // "manage": menu Operasional (catat, ubah, hapus). "log": tab di Laporan Keuangan, hanya baca.
  mode: "manage" | "log";
};

// Biaya operasional per outlet (spesifikasi 3.13 dan 5.3) beserta baris insentif otomatis.
export async function ExpensesOverview({ searchParams, mode }: ExpensesOverviewProps) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const { month, from, to, label } = monthFromParam(params.month);
  const basePath = mode === "manage" ? "/super/expenses" : "/super/finance/expenses";
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const outlet = outlets.find((item) => String(item.id) === params.warehouse) ?? null;
  const [expenses, incentives, payers] = await Promise.all([
    listExpenses(db, user, { from, to, warehouseId: outlet?.id }),
    listIncentiveDays(db, user, { from, to, warehouseId: outlet?.id }),
    db.user.findMany({
      where: { role: "super_admin" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const linkFor = (warehouse: string | null) =>
    `${basePath}?${new URLSearchParams({ month, ...(warehouse ? { warehouse } : {}) })}`;

  // Total per outlet: kategori biaya ditambah insentif otomatis.
  const totals = (outlet ? [outlet] : outlets).map((item) => {
    const byCategory = Object.fromEntries(
      Object.keys(expenseCategoryLabel).map((key) => [
        key,
        expenses
          .filter((row) => row.warehouseId === item.id && row.category === key)
          .reduce((sum, row) => sum + Number(row.amount), 0),
      ]),
    ) as Record<ExpenseCategoryKey, number>;
    const incentive = incentives
      .filter((row) => row.outlet === item.name)
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const total = Object.values(byCategory).reduce((sum, value) => sum + value, 0) + incentive;
    return { ...item, byCategory, incentive, total };
  });

  const categories = Object.keys(expenseCategoryLabel) as ExpenseCategoryKey[];
  const showTotalColumn = totals.length > 1;
  const summaryRows: { label: string; values: number[]; strong?: boolean }[] = [
    ...categories.map((key) => ({
      label: expenseCategoryLabel[key],
      values: totals.map((row) => row.byCategory[key]),
    })),
    { label: "Insentif karyawan", values: totals.map((row) => row.incentive) },
    { label: "Total", values: totals.map((row) => row.total), strong: true },
  ];

  return (
    <>
      <PageHeader
        title={mode === "manage" ? "Operasional" : `Operasional ${label}`}
        description={
          mode === "manage"
            ? "Biaya rutin outlet: listrik, iuran, internet, dan lain-lain. Insentif karyawan dihitung otomatis dari absensi dan pemasukan."
            : "Hanya baca. Catat atau ubah biaya di menu Operasional."
        }
      >
        {mode === "log" ? (
          <Button asChild variant="outline" className="h-11 px-fib-2">
            <Link href={`/super/expenses?month=${month}`}>Buka Operasional</Link>
          </Button>
        ) : null}
        <Button asChild variant="outline" className="h-11 px-fib-2">
          <a href={`/api/export?type=expenses&month=${month}`}>
            <Download aria-hidden />
            Unduh Excel
          </a>
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedNav
          label="Pilih outlet"
          active={outlet ? String(outlet.id) : "all"}
          items={[
            { key: "all", label: "Semua outlet", href: linkFor(null) },
            ...outlets.map((item) => ({
              key: String(item.id),
              label: item.name,
              href: linkFor(String(item.id)),
            })),
          ]}
        />
        <MonthForm
          action={basePath}
          month={month}
          hidden={outlet ? { warehouse: String(outlet.id) } : undefined}
        />
      </div>

      {/* Golden ratio: daftar biaya (1,618) di kiri, ringkasan (1) di kanan. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-fib-3 xl:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]">
        <ExpenseManager
          expenses={expenses}
          incentives={incentives}
          outlets={outlets}
          payers={payers}
          defaultOutletId={outlet?.id ?? outlets[0]?.id ?? 0}
          defaultPayerId={user.userId}
          today={todayKey() < to ? todayKey() : to}
          readOnly={mode === "log"}
        />

        <section aria-labelledby="expense-summary" className={cn(cardClass, "min-w-0 p-fib-3")}>
          <h2 id="expense-summary" className="text-lg">
            Ringkasan {label}
          </h2>
          {/* Banyak outlet: tabel digulir di dalam kartunya, halaman tidak ikut melebar. */}
          <div className="mt-fib-2 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b">
                  <th
                    scope="col"
                    className="h-11 pr-fib-2 text-left text-xs font-medium text-muted-foreground"
                  >
                    Kategori
                  </th>
                  {totals.map((row) => (
                    <th
                      key={row.id}
                      scope="col"
                      className="h-11 pl-fib-2 text-right text-xs font-medium text-muted-foreground"
                    >
                      {row.name}
                    </th>
                  ))}
                  {showTotalColumn ? (
                    <th
                      scope="col"
                      className="h-11 pl-fib-2 text-right text-xs font-medium text-muted-foreground"
                    >
                      Total
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {summaryRows.map((line) => (
                  <tr
                    key={line.label}
                    className={cn("border-b last:border-0", line.strong && "font-semibold")}
                  >
                    <th
                      scope="row"
                      className={cn(
                        "h-11 pr-fib-2 text-left",
                        line.strong ? "font-semibold" : "font-normal text-muted-foreground",
                      )}
                    >
                      {line.label}
                    </th>
                    {line.values.map((value, index) => (
                      <td key={totals[index].id} className="pl-fib-2 text-right tabular-nums">
                        {formatRupiah(value)}
                      </td>
                    ))}
                    {showTotalColumn ? (
                      <td className="pl-fib-2 text-right tabular-nums">
                        {formatRupiah(line.values.reduce((sum, value) => sum + value, 0))}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
