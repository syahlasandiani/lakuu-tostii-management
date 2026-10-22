import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeDollarSign, Clock, Gift } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { MonthForm } from "@/features/finance/components/month-form";
import { EmployeeActions } from "@/features/master/components/employees-view";
import { AttendanceTable } from "@/features/payroll/components/attendance-table";
import { employeeTypeLabel } from "@/features/payroll/labels";
import { formatDateKey, formatRupiah } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getEmployeeDetail } from "@/server/dto/attendance";
import { monthFromParam, todayKey } from "@/server/time";

// Rincian karyawan: data dan tombol tindakannya, lalu absensi sebulan beserta upah dan insentif,
// termasuk koreksi absensi oleh Super Admin.
export async function EmployeeDetailOverview({
  params,
  searchParams,
}: PageProps<"/super/employees/[id]">) {
  const user = await requirePageUser("super_admin");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { month, from, to, label } = monthFromParam(query.month);
  const employee = Number.isInteger(Number(id))
    ? await getEmployeeDetail(db, user, Number(id), { from, to })
    : null;
  if (!employee) notFound();
  const payroll = employee.payroll;
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const today = todayKey();

  return (
    <>
      <Link
        href="/super/employees"
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Karyawan
      </Link>
      <PageHeader
        title={employee.name}
        description={`${employee.outlet} · ${employeeTypeLabel[employee.type]}`}
      >
        <EmployeeActions
          employee={{
            id: employee.id,
            userId: employee.userId,
            name: employee.name,
            email: employee.email,
            warehouseId: employee.warehouseId,
            outlet: employee.outlet,
            position: employee.position,
            type: employee.type,
            startDate: employee.startDate,
            status: employee.status,
            mustChangePassword: employee.mustChangePassword,
            accountActive: employee.accountActive,
          }}
          outlets={outlets}
          today={today}
        />
      </PageHeader>

      <SectionCard>
        <dl className="grid gap-fib-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Outlet", employee.outlet],
            ["Jabatan", employee.position ?? "-"],
            ["Tipe", employeeTypeLabel[employee.type]],
            ["Tanggal masuk", employee.startDate ? formatDateKey(employee.startDate) : "-"],
            [
              "Akun",
              employee.email === null
                ? "Belum punya akun"
                : employee.accountActive
                  ? employee.email
                  : `${employee.email} (nonaktif)`,
            ],
            ["Status", employee.status === "active" ? "Aktif" : "Nonaktif"],
          ].map(([term, value]) => (
            <div key={term} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-muted-foreground">{term}</dt>
              <dd className="truncate font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>

      <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg">Absensi dan gaji {label}</h2>
        <MonthForm action={`/super/employees/${employee.id}`} month={month} />
      </div>

      <section aria-label="Gaji bulan ini" className="grid gap-fib-2 sm:grid-cols-3">
        <StatCard
          label="Upah"
          value={formatRupiah(Number(payroll?.wage ?? 0))}
          icon={Clock}
          footer={
            <p className="text-xs text-muted-foreground">
              {payroll?.daysWorked ?? 0} hari · {payroll?.hours ?? 0} jam
            </p>
          }
        />
        <StatCard
          label="Insentif"
          value={formatRupiah(Number(payroll?.incentive ?? 0))}
          icon={Gift}
          footer={
            <p className="text-xs text-muted-foreground">{payroll?.incentiveDays ?? 0} hari</p>
          }
        />
        <StatCard
          label="Total gaji"
          value={formatRupiah(Number(payroll?.total ?? 0))}
          icon={BadgeDollarSign}
          footer={<p className="text-xs text-muted-foreground">{label}</p>}
        />
      </section>

      <AttendanceTable employeeId={employee.id} days={payroll?.days ?? []} today={today} />
    </>
  );
}
