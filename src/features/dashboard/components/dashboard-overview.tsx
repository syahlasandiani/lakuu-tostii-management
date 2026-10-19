import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  CalendarOff,
  CircleCheck,
  CircleDashed,
  PackageMinus,
  ReceiptText,
  TriangleAlert,
  UserX,
} from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { formatClock, formatDateKey, formatLongDate, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getDashboard, type DayReport } from "@/server/services/dashboard-queries";
import { todayKey } from "@/server/time";

type Status = "done" | "holiday" | "open";

const statusStyle: Record<Status, { className: string; icon: typeof CircleCheck }> = {
  done: { className: "bg-emerald-50 text-emerald-700", icon: CircleCheck },
  holiday: { className: "bg-zinc-100 text-zinc-700", icon: CalendarOff },
  open: { className: "bg-amber-50 text-amber-800", icon: CircleDashed },
};

function StatusBadge({ status, label }: { status: Status; label: string }) {
  const { className, icon: Icon } = statusStyle[status];
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1 rounded-full px-fib-1 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {label}
    </span>
  );
}

const countStatus = (day: DayReport): Status =>
  day.count === "completed" ? "done" : day.count === "holiday" ? "holiday" : "open";
const revenueStatus = (day: DayReport): Status =>
  day.revenue === "submitted" ? "done" : day.revenue === "holiday" ? "holiday" : "open";

// Dashboard Super Admin (spesifikasi KF-10).
export async function DashboardOverview() {
  const user = await requirePageUser("super_admin");
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const today = todayKey();
  const data = await getDashboard(db, user, today);
  const lowTotal = data.lowStock.reduce((sum, row) => sum + row.count, 0);
  const unpaidTotal = data.unpaid.reduce((sum, row) => sum + Number(row.amount), 0);

  return (
    <>
      <PageHeader title="Dashboard" description={formatLongDate(new Date())} />

      <section aria-label="Laporan outlet hari ini" className="flex flex-col gap-fib-2">
        <h2 className="text-lg">Laporan outlet hari ini</h2>
        <div className="grid gap-fib-2 md:grid-cols-2 xl:grid-cols-3">
          {data.outlets.map((outlet) => {
            const day = outlet.days[0];
            return (
              <Link
                key={outlet.id}
                href={`/super/daily?warehouse=${outlet.id}`}
                className={cn(
                  cardClass,
                  "flex items-center gap-fib-2 p-fib-2 transition-shadow hover:shadow-md sm:p-fib-3",
                )}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-fib-1">
                  <span className="font-semibold">{outlet.name}</span>
                  <div className="flex flex-wrap gap-fib-1">
                    <StatusBadge
                      status={countStatus(day)}
                      label={
                        day.count === "completed"
                          ? `Cek Stok ${formatClock(new Date(day.countAt!))}`
                          : day.count === "holiday"
                            ? "Libur"
                            : "Cek Stok belum"
                      }
                    />
                    {day.revenue === "holiday" ? null : (
                      <StatusBadge
                        status={revenueStatus(day)}
                        label={
                          day.revenue === "submitted"
                            ? formatRupiah(Number(day.revenueTotal))
                            : "Pemasukan belum"
                        }
                      />
                    )}
                  </div>
                </div>
                <ArrowRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            );
          })}
        </div>
      </section>

      <section
        aria-label="Perlu perhatian"
        className="grid gap-fib-2 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Link href="/super/stock" className="rounded-xl transition-shadow hover:shadow-md">
          <StatCard
            label="Di bawah stok minimum"
            value={`${lowTotal} barang`}
            icon={PackageMinus}
            footer={
              <p className="text-xs text-muted-foreground">
                {lowTotal === 0
                  ? "Semua gudang aman"
                  : data.lowStock
                      .filter((row) => row.count > 0)
                      .map((row) => `${row.name} ${row.count}`)
                      .join(" · ")}
              </p>
            }
          />
        </Link>
        <Link href="/super/purchases" className="rounded-xl transition-shadow hover:shadow-md">
          <StatCard
            label="Reimburse belum dibayar"
            value={formatRupiah(unpaidTotal)}
            icon={ReceiptText}
            footer={
              <p className="text-xs text-muted-foreground">
                {data.unpaid
                  .map((row) => `${row.name} ${formatRupiah(Number(row.amount))}`)
                  .join(" · ")}
              </p>
            }
          />
        </Link>
        <Link href="/super/stock/review" className="rounded-xl transition-shadow hover:shadow-md">
          <StatCard
            label="Penyesuaian perlu ditinjau"
            value={`${data.needsReview} catatan`}
            icon={TriangleAlert}
            footer={
              <p className="text-xs text-muted-foreground">
                Sisa fisik lebih banyak dari catatan sistem
              </p>
            }
          />
        </Link>
        <Link href="/super/payroll" className="rounded-xl transition-shadow hover:shadow-md">
          <StatCard
            label="Lupa absen pulang"
            value={`${data.openAttendances} absen`}
            icon={UserX}
            footer={
              <p className="text-xs text-muted-foreground">Koreksi di halaman detail karyawan</p>
            }
          />
        </Link>
      </section>

      <SectionCard title="Riwayat 7 hari">
        <div className="relative -mx-fib-2 overflow-x-auto px-fib-2 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[46rem] border-collapse">
            <thead>
              <tr className="bg-surface">
                <th
                  scope="col"
                  className="h-[3.4375rem] rounded-l-lg px-fib-2 text-left text-xs font-medium"
                >
                  Outlet
                </th>
                {data.dates.map((date) => (
                  <th
                    key={date}
                    scope="col"
                    className="h-[3.4375rem] px-fib-1 text-left text-xs font-medium last:rounded-r-lg"
                  >
                    {date === today ? "Hari ini" : formatDateKey(date).replace(/ \d{4}$/, "")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.outlets.map((outlet) => (
                <tr key={outlet.id} className="border-b last:border-0">
                  <th scope="row" className="px-fib-2 py-fib-1 text-left text-sm font-medium">
                    {outlet.name}
                  </th>
                  {outlet.days.map((day) => (
                    <td key={day.date} className="px-fib-1 py-fib-1 align-top">
                      <Link
                        href={`/super/daily?warehouse=${outlet.id}&date=${day.date}`}
                        aria-label={`${outlet.name} ${formatDateKey(day.date)}`}
                        className="flex flex-col gap-1 rounded-lg p-1 transition-colors hover:bg-surface"
                      >
                        {day.count === "holiday" ? (
                          <StatusBadge status="holiday" label="Libur" />
                        ) : (
                          <>
                            <StatusBadge
                              status={countStatus(day)}
                              label={day.count === "completed" ? "Stok" : "Stok belum"}
                            />
                            <StatusBadge
                              status={revenueStatus(day)}
                              label={day.revenue === "submitted" ? "Pemasukan" : "Pemasukan belum"}
                            />
                          </>
                        )}
                      </Link>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-64 rounded-lg bg-black/5" />
      <div className="grid gap-fib-2 md:grid-cols-3">
        {[1, 2, 3].map((key) => (
          <div key={key} className="h-28 rounded-xl bg-black/5" />
        ))}
      </div>
      <div className="h-80 rounded-xl bg-black/5" />
    </div>
  );
}
