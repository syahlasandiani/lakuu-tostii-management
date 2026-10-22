import Link from "next/link";
import { Download } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { pillTabClass } from "@/components/shared/pill-tab";
import { cardClass } from "@/components/shared/section-card";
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
  const grandTotal = totals.reduce((sum, row) => sum + row.total, 0);

  return (
    <>
      <PageHeader
        title={mode === "manage" ? "Operasional" : `Operasional ${label}`}
        description={
          mode === "manage"
            ? `Biaya ${label} per outlet. Insentif karyawan dihitung otomatis.`
            : `Total ${formatRupiah(grandTotal)}, termasuk insentif otomatis. Catat atau ubah biaya di menu Operasional.`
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
          action={basePath}
          month={month}
          hidden={outlet ? { warehouse: String(outlet.id) } : undefined}
        />
      </div>

      <section aria-label="Total per outlet" className="grid gap-fib-2 md:grid-cols-2">
        {totals.map((row) => (
          <div key={row.id} className={cn(cardClass, "flex flex-col gap-fib-2 p-fib-2 sm:p-fib-3")}>
            <div className="flex items-baseline justify-between gap-fib-2">
              <h2 className="text-lg">{row.name}</h2>
              <p className="text-xl font-semibold tabular-nums">{formatRupiah(row.total)}</p>
            </div>
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-fib-2 gap-y-1 text-sm">
              {(Object.keys(expenseCategoryLabel) as ExpenseCategoryKey[]).map((key) => (
                <div key={key} className="contents">
                  <dt className="text-muted-foreground">{expenseCategoryLabel[key]}</dt>
                  <dd className="text-right tabular-nums">{formatRupiah(row.byCategory[key])}</dd>
                </div>
              ))}
              <dt className="text-muted-foreground">Insentif karyawan</dt>
              <dd className="text-right tabular-nums">{formatRupiah(row.incentive)}</dd>
            </dl>
          </div>
        ))}
      </section>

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
    </>
  );
}
