import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  CalendarX,
  PackageMinus,
  ReceiptText,
  TriangleAlert,
  UserX,
} from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { ActionList, type ActionItem } from "@/features/dashboard/components/action-list";
import { StatusBadge, type DailyStatus } from "@/components/shared/status-badge";
import { formatClock, formatDateKey, formatLongDate, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getDashboard, type DayReport } from "@/server/services/dashboard-queries";
import { todayKey } from "@/server/time";

const countStatus = (day: DayReport): DailyStatus =>
  day.count === "completed" ? "done" : day.count === "holiday" ? "holiday" : "open";
const revenueStatus = (day: DayReport): DailyStatus =>
  day.revenue === "submitted" ? "done" : day.revenue === "holiday" ? "holiday" : "open";

// Dashboard Super Admin (spesifikasi KF-10).
export async function DashboardOverview() {
  const user = await requirePageUser("super_admin");
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const today = todayKey();
  const data = await getDashboard(db, user, today);
  const yesterday = data.dates[1];
  const actions: ActionItem[] = [
    ...data.outlets.flatMap((outlet): ActionItem[] => {
      const day = outlet.days[1];
      const missing = [
        day.count === "open" ? "Cek Stok" : null,
        day.revenue === "open" ? "pemasukan" : null,
      ].filter(Boolean);
      if (missing.length === 0) return [];
      return [
        {
          key: `late-${outlet.id}`,
          icon: CalendarX,
          title: `${outlet.name}: ${missing.join(" dan ")} kemarin belum dikirim`,
          detail: `${formatDateKey(yesterday)} · isi lewat Laporan Harian atau tandai libur`,
          href: `/super/daily?warehouse=${outlet.id}&date=${yesterday}`,
          tone: "urgent",
        },
      ];
    }),
    ...data.openAttendances.map((row): ActionItem => ({
      key: `open-${row.employeeId}-${row.date}`,
      icon: UserX,
      title: `${row.name} belum absen pulang`,
      detail: `${formatDateKey(row.date)} · tutup absensinya di detail karyawan`,
      href: `/super/master/employees/${row.employeeId}?month=${row.date.slice(0, 7)}`,
      tone: "urgent",
    })),
    ...(data.needsReview > 0
      ? [
          {
            key: "review",
            icon: TriangleAlert,
            title: `${data.needsReview} penyesuaian stok perlu ditinjau`,
            detail: "Sisa fisik lebih banyak dari catatan sistem",
            href: "/super/stock/review",
            tone: "normal" as const,
          },
        ]
      : []),
    ...data.lowStock
      .filter((row) => row.count > 0)
      .map((row): ActionItem => ({
        key: `low-${row.warehouseId}`,
        icon: PackageMinus,
        title: `${row.count} barang di bawah stok minimum di ${row.name}`,
        detail: "Catat pembelian atau kirim dari Pusat",
        href: `/super/stock?warehouse=${row.warehouseId}&status=restock`,
        tone: "normal",
      })),
    ...data.unpaid
      .filter((row) => Number(row.amount) > 0)
      .map((row): ActionItem => ({
        key: `unpaid-${row.name}`,
        icon: ReceiptText,
        title: `Reimburse ${row.name} belum dibayar ${formatRupiah(Number(row.amount))}`,
        href: "/super/reimbursements",
        tone: "normal",
      })),
  ];

  return (
    <>
      <PageHeader title="Dashboard" description={formatLongDate(new Date())} />

      <ActionList items={actions} />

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
                          ? `Cek Stok terkirim ${formatClock(new Date(day.countAt!))}`
                          : day.count === "holiday"
                            ? "Libur"
                            : "Cek Stok belum dikirim"
                      }
                    />
                    {day.revenue === "holiday" ? null : (
                      <StatusBadge
                        status={revenueStatus(day)}
                        label={
                          day.revenue === "submitted"
                            ? `Pemasukan ${formatRupiah(Number(day.revenueTotal))}`
                            : "Pemasukan belum dikirim"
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

      <SectionCard title="Riwayat 7 hari">
        {/* Di HP: per outlet, hanya hari yang belum lengkap agar daftar tetap pendek. */}
        <div className="flex flex-col gap-fib-2 sm:hidden">
          {data.outlets.map((outlet) => {
            const missing = outlet.days.filter(
              (day) => day.count === "open" || day.revenue === "open",
            );
            return (
              <div key={outlet.id} className="flex flex-col gap-fib-1">
                <p className="text-sm font-semibold">{outlet.name}</p>
                {missing.length === 0 ? (
                  <StatusBadge status="done" label="7 hari lengkap" />
                ) : (
                  <ul className="flex flex-col">
                    {missing.map((day) => (
                      <li key={day.date} className="border-b last:border-0">
                        <Link
                          href={`/super/daily?warehouse=${outlet.id}&date=${day.date}`}
                          className="flex min-h-11 flex-wrap items-center gap-fib-1 py-1 text-sm"
                        >
                          <span className="w-24 shrink-0 text-muted-foreground">
                            {day.date === today ? "Hari ini" : formatDateKey(day.date)}
                          </span>
                          {day.count === "open" ? (
                            <StatusBadge status="open" label="Cek Stok belum" />
                          ) : null}
                          {day.revenue === "open" ? (
                            <StatusBadge status="open" label="Pemasukan belum" />
                          ) : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        <div className="relative overflow-x-auto max-sm:hidden">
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
                              label={day.count === "completed" ? "Cek Stok" : "Cek Stok belum"}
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
      <div className="h-48 rounded-xl bg-black/5" />
      <div className="grid gap-fib-2 md:grid-cols-2">
        {[1, 2].map((key) => (
          <div key={key} className="h-24 rounded-xl bg-black/5" />
        ))}
      </div>
      <div className="h-80 rounded-xl bg-black/5" />
    </div>
  );
}
