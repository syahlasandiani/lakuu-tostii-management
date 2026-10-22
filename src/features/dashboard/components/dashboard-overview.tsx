import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  CalendarX,
  ChartLine,
  ChevronDown,
  PackageMinus,
  ReceiptText,
  UserX,
} from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { ActionList, type ActionItem } from "@/features/dashboard/components/action-list";
import { formatDateKey, formatLongDate, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getDashboard, type DayReport } from "@/server/services/dashboard-queries";
import { computeProfitLossAll } from "@/server/services/profit-loss";
import { clockKey, monthFromParam, todayKey } from "@/server/time";

// Jam batas harian (spesifikasi 3.1): lewat pukul 23.00 rekap stok yang belum dikirim ditandai
// "Belum selesai". Isian tidak dikunci karena jam.
const DAILY_DEADLINE = "23:00";

// Status laporan hari ini di kartu outlet: sudah, belum, atau libur.
function todayTone(status: "open" | "completed" | "submitted" | "holiday"): {
  tone: StatusTone;
  label: string;
} {
  if (status === "holiday") return { tone: "holiday", label: "Libur" };
  if (status === "open") return { tone: "pending", label: "Belum dikirim" };
  return { tone: "done", label: "Sudah dikirim" };
}

// Status rekap stok per tanggal (spesifikasi 3.8, tabel status laporan stok).
function countTone(day: DayReport & { date: string }, today: string, pastDeadline: boolean) {
  if (day.count === "holiday") return { tone: "holiday" as const, label: "Libur" };
  if (day.count === "completed") {
    return { tone: "done" as const, label: day.noChange ? "Tanpa perubahan" : "Selesai" };
  }
  const late = day.date < today || pastDeadline;
  return late
    ? { tone: "late" as const, label: "Belum selesai" }
    : { tone: "idle" as const, label: "Belum diisi" };
}

// Dashboard Super Admin (spesifikasi 5.3).
export async function DashboardOverview() {
  const user = await requirePageUser("super_admin");
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const now = new Date();
  const today = todayKey(now);
  const pastDeadline = clockKey(now) >= DAILY_DEADLINE;
  const { month, label: monthLabel } = monthFromParam(today.slice(0, 7));
  const [data, profitLoss] = await Promise.all([
    getDashboard(db, user, today),
    computeProfitLossAll(db, user, month),
  ]);
  const lowTotal = data.lowStock.reduce((sum, row) => sum + row.count, 0);
  // Kartu barang menipis membuka gudang pertama yang punya barang menipis.
  const lowFirst = data.lowStock.find((row) => row.count > 0);
  const unpaidTotal = data.unpaid.reduce((sum, row) => sum + Number(row.amount), 0);
  const netTotal = profitLoss.reports.reduce((sum, report) => sum + Number(report.netProfit), 0);

  // Hal yang sudah lewat waktunya dan perlu diurus Super Admin, masing-masing dengan tautan langsung.
  const yesterday = data.dates[1];
  const actions: ActionItem[] = [
    ...data.outlets.flatMap((outlet): ActionItem[] => {
      const day = outlet.days[1];
      const missing = [
        day.count === "open" ? "rekap stok" : null,
        day.revenue === "open" ? "pemasukan" : null,
      ].filter(Boolean);
      if (missing.length === 0) return [];
      return [
        {
          key: `late-${outlet.id}`,
          icon: CalendarX,
          title: `${outlet.name}: ${missing.join(" dan ")} kemarin belum dikirim`,
          detail: `${formatDateKey(yesterday)} · isi atau tandai libur di halaman koreksi`,
          href: `/super/stock/correction/${outlet.id}?date=${yesterday}`,
          tone: "urgent",
        },
      ];
    }),
    ...data.openAttendances.map((row): ActionItem => ({
      key: `open-${row.employeeId}-${row.date}`,
      icon: UserX,
      title: `${row.name} belum absen pulang`,
      detail: `${formatDateKey(row.date)} · tutup absensinya di rincian karyawan`,
      href: `/super/employees/${row.employeeId}?month=${row.date.slice(0, 7)}`,
      tone: "urgent",
    })),
  ];

  return (
    <>
      <PageHeader title="Dashboard" description={`Halo ${user.name}. ${formatLongDate(now)}.`} />

      <ActionList items={actions} />

      <section aria-label="Laporan karyawan hari ini" className="flex flex-col gap-fib-2">
        <h2 className="text-lg">Laporan karyawan hari ini</h2>
        <div className="grid gap-fib-2 md:grid-cols-2">
          {data.outlets.map((outlet) => {
            const day = outlet.days[0];
            const count = todayTone(day.count);
            const revenue = todayTone(day.revenue);
            return (
              <div
                key={outlet.id}
                className={cn(cardClass, "flex flex-col gap-fib-2 p-fib-2 sm:p-fib-3")}
              >
                <span className="font-semibold">{outlet.name}</span>
                <dl className="flex flex-col gap-fib-1 text-sm">
                  <div className="flex items-center justify-between gap-fib-2">
                    <dt>Rekap Stok</dt>
                    <dd>
                      <StatusBadge {...count} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-fib-2">
                    <dt>Laporan Pemasukan</dt>
                    <dd>
                      <StatusBadge {...revenue} />
                    </dd>
                  </div>
                </dl>
                <Link
                  href={`/super/stock/correction/${outlet.id}`}
                  className="flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  Lihat rekap stok hari ini
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-label="Ringkasan" className="grid gap-fib-2 sm:grid-cols-3">
        <Link
          href={`/super/stock?status=restock${lowFirst ? `&warehouse=${lowFirst.warehouseId}` : ""}`}
          className="rounded-xl transition-shadow hover:shadow-md"
        >
          <StatCard
            label="Barang menipis"
            value={`${lowTotal} barang`}
            icon={PackageMinus}
            footer={
              <p className="text-xs text-muted-foreground">
                {lowTotal === 0
                  ? "Semua lokasi aman"
                  : data.lowStock
                      .filter((row) => row.count > 0)
                      .map((row) => `${row.name} ${row.count}`)
                      .join(" · ")}
              </p>
            }
          />
        </Link>
        <Link
          href="/super/finance/reimbursements"
          className="rounded-xl transition-shadow hover:shadow-md"
        >
          <StatCard
            label="Reimburse belum dibayar"
            value={formatRupiah(unpaidTotal)}
            icon={ReceiptText}
            footer={
              <p className="text-xs text-muted-foreground">
                Pembelian {monthLabel}:{" "}
                {data.unpaid
                  .map((row) => `${row.name} ${formatRupiah(Number(row.amount))}`)
                  .join(" · ")}
              </p>
            }
          />
        </Link>
        <Link
          href="/super/finance/profit-loss"
          className="rounded-xl transition-shadow hover:shadow-md"
        >
          <StatCard
            label={`Laba bersih ${monthLabel}`}
            value={formatRupiah(netTotal)}
            icon={ChartLine}
            footer={<p className="text-xs text-muted-foreground">Draf, semua outlet digabung</p>}
          />
        </Link>
      </section>

      <section aria-label={`Laba rugi ${monthLabel}`} className="flex flex-col gap-fib-2">
        <h2 className="text-lg">Laba rugi {monthLabel} (draf)</h2>
        <div className="grid gap-fib-2 md:grid-cols-2">
          {profitLoss.reports.map((report) => (
            <div
              key={report.warehouseId}
              className={cn(cardClass, "flex flex-col gap-fib-2 p-fib-2 sm:p-fib-3")}
            >
              <span className="font-semibold">{report.outlet}</span>
              <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-fib-2 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Pemasukan</dt>
                <dd className="text-right tabular-nums">
                  {formatRupiah(Number(report.revenue.total))}
                </dd>
                <dt className="text-muted-foreground">Laba kotor</dt>
                <dd className="text-right tabular-nums">
                  {formatRupiah(Number(report.grossProfit))}
                </dd>
                <dt className="font-medium">Laba bersih</dt>
                <dd
                  className={cn(
                    "text-right font-semibold tabular-nums",
                    Number(report.netProfit) < 0 && "text-red-700",
                  )}
                >
                  {formatRupiah(Number(report.netProfit))}
                </dd>
              </dl>
            </div>
          ))}
        </div>
      </section>

      <SectionCard>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-fib-2 text-lg [&::-webkit-details-marker]:hidden">
            Riwayat laporan 7 hari terakhir
            <ChevronDown
              className="size-5 text-muted-foreground transition-transform group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <ul className="mt-fib-2 flex flex-col">
            {data.dates.map((date, index) => (
              <li
                key={date}
                className="flex flex-col gap-fib-1 border-b py-fib-2 last:border-0 md:flex-row md:items-start md:gap-fib-3"
              >
                <span className="text-sm font-medium md:w-36 md:shrink-0">
                  {date === today ? "Hari ini" : formatDateKey(date)}
                </span>
                <div className="flex flex-1 flex-col gap-fib-1">
                  {data.outlets.map((outlet) => {
                    const day = { ...outlet.days[index], date };
                    return (
                      <div key={outlet.id} className="flex flex-wrap items-center gap-fib-1">
                        <span className="w-20 text-sm text-muted-foreground">{outlet.name}</span>
                        <Link
                          href={`/super/stock/correction/${outlet.id}?date=${date}`}
                          aria-label={`Rekap stok ${outlet.name} ${formatDateKey(date)}`}
                          className="rounded-full transition-opacity hover:opacity-80"
                        >
                          <StatusBadge {...countTone(day, today, pastDeadline && date === today)} />
                        </Link>
                        {day.count === "holiday" ? null : (
                          <StatusBadge
                            tone={day.revenue === "submitted" ? "done" : "idle"}
                            label={day.revenue === "submitted" ? "Pemasukan" : "Pemasukan belum"}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </details>
      </SectionCard>
    </>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-64 rounded-lg bg-black/5" />
      <div className="grid gap-fib-2 md:grid-cols-2">
        {[1, 2].map((key) => (
          <div key={key} className="h-36 rounded-xl bg-black/5" />
        ))}
      </div>
      <div className="grid gap-fib-2 md:grid-cols-3">
        {[1, 2, 3].map((key) => (
          <div key={key} className="h-28 rounded-xl bg-black/5" />
        ))}
      </div>
      <div className="h-40 rounded-xl bg-black/5" />
    </div>
  );
}
