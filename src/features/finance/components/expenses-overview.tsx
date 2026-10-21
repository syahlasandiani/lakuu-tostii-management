import { PageHeader } from "@/components/layout/page-header";
import { FinanceTabs } from "@/features/finance/components/finance-tabs";
import { SectionCard } from "@/components/shared/section-card";
import { ExpenseManager } from "@/features/finance/components/expense-manager";
import { MonthForm } from "@/features/finance/components/month-form";
import { formatDateKey, formatRupiah } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listExpenses } from "@/server/services/expenses";
import { computePayroll } from "@/server/services/payroll";
import { monthFromParam, todayKey } from "@/server/time";

// Biaya operasional per outlet (KF-20, KF-45) dan baris insentif otomatis per outlet per hari.
export async function ExpensesOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/expenses">["searchParams"];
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
  const [expenses, payroll, payers] = await Promise.all([
    listExpenses(db, user, { from, to, warehouseId: outlet?.id }),
    computePayroll(db, user, { from, to, warehouseId: outlet?.id }),
    db.user.findMany({
      where: { role: "super_admin" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  // Insentif otomatis: dijumlah per outlet per tanggal dari absensi dan omset.
  const incentives = new Map<
    string,
    { outlet: string; date: string; amount: number; people: number }
  >();
  for (const row of payroll) {
    for (const day of row.days) {
      if (Number(day.incentive) === 0) continue;
      const key = `${row.outlet}:${day.date}`;
      const entry = incentives.get(key) ?? {
        outlet: row.outlet,
        date: day.date,
        amount: 0,
        people: 0,
      };
      entry.amount += Number(day.incentive);
      entry.people += 1;
      incentives.set(key, entry);
    }
  }
  const incentiveRows = [...incentives.values()].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <PageHeader
        title="Laporan Keuangan"
        description={`Biaya Operasional · ${outlet?.name ?? "Semua Outlet"} · ${label}`}
      />
      <FinanceTabs active="/super/expenses" month={month} />
      <MonthForm
        action="/super/expenses"
        month={month}
        outlet={{ options: outlets, value: outlet ? String(outlet.id) : "", allowAll: true }}
      />

      <ExpenseManager
        expenses={expenses}
        outlets={outlets}
        payers={payers}
        defaultOutletId={outlet?.id ?? outlets[0]?.id ?? 0}
        defaultPayerId={user.userId}
        today={todayKey() < to ? todayKey() : to}
      />

      <SectionCard
        title="Insentif otomatis"
        action={
          <p className="text-sm text-muted-foreground">
            Total {formatRupiah(incentiveRows.reduce((sum, row) => sum + row.amount, 0))}
          </p>
        }
      >
        {incentiveRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada insentif {label}. Insentif muncul untuk karyawan tetap yang masuk pada hari
            omset outletnya mencapai batas.
          </p>
        ) : (
          <ul className="flex flex-col">
            {incentiveRows.map((row) => (
              <li
                key={`${row.outlet}:${row.date}`}
                className="flex justify-between gap-fib-2 border-b py-fib-1 text-sm last:border-0"
              >
                <span>
                  {formatDateKey(row.date)} · {row.outlet}
                </span>
                <span className="text-muted-foreground">{row.people} karyawan</span>
                <span className="font-medium">{formatRupiah(row.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
