import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, CalendarX, UserX } from "lucide-react";

import { GreetingHeader } from "@/components/layout/greeting-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { ActionList, type ActionItem } from "@/features/dashboard/components/action-list";
import { formatClock, formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getDashboard, type DayReport } from "@/server/services/dashboard-queries";
import { computeProfitLossAll } from "@/server/services/profit-loss";
import { clockKey, monthFromParam, todayKey } from "@/server/time";

// Jam batas harian (spesifikasi 3.1): lewat pukul 23.00 rekap stok yang belum dikirim ditandai
// "Belum selesai". Isian tidak dikunci karena jam.
const DAILY_DEADLINE = "23:00";

type Badge = { tone: StatusTone; label: string };

// Status rekap stok hari ini di kartu outlet.
function countToday(day: DayReport): Badge {
  if (day.count === "holiday") return { tone: "holiday", label: "Libur" };
  if (day.count === "completed") {
    const at = day.countAt ? ` pukul ${formatClock(new Date(day.countAt))}` : "";
    return { tone: "done", label: `Terkirim${at}` };
  }
  return { tone: "pending", label: "Belum dikirim" };
}

// Status laporan pemasukan hari ini di kartu outlet, beserta totalnya bila sudah dikirim.
function revenueToday(day: DayReport): Badge {
  if (day.revenue === "holiday") return { tone: "holiday", label: "Libur" };
  if (day.revenue === "submitted") {
    return { tone: "done", label: formatRupiah(Number(day.revenueTotal ?? 0)) };
  }
  return { tone: "pending", label: "Belum dikirim" };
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

const headCell = "h-11 px-fib-2 text-left text-xs font-medium text-muted-foreground";

// Dashboard Super Admin (spesifikasi 5.3), dengan pola yang sama seperti dashboard karyawan:
// sapaan, hal yang perlu ditindaklanjuti, lalu laporan hari ini dan ringkasan bulan berjalan.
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
  const lowFirst = data.lowStock.find((row) => row.count > 0);
  const unpaidTotal = data.unpaid.reduce((sum, row) => sum + Number(row.amount), 0);
  const netTotal = profitLoss.reports.reduce((sum, report) => sum + Number(report.netProfit), 0);

  // Kemajuan laporan hari ini: rekap stok dan pemasukan setiap outlet (libur dihitung selesai).
  const reportsTotal = data.outlets.length * 2;
  const reportsDone = data.outlets.reduce((sum, outlet) => {
    const day = outlet.days[0];
    return sum + Number(day.count !== "open") + Number(day.revenue !== "open");
  }, 0);

  // Hal yang sudah lewat waktunya, masing-masing dengan tautan langsung.
  const yesterday = data.dates[1];
  const actions: ActionItem[] = [
    ...data.outlets.flatMap((outlet): ActionItem[] => {
      const day = outlet.days[1];
      const missing = [
        day.count === "open" ? "rekap stok" : null,
        day.revenue === "open" ? "laporan pemasukan" : null,
      ].filter(Boolean);
      if (missing.length === 0) return [];
      return [
        {
          key: `late-${outlet.id}`,
          icon: CalendarX,
          title: `${outlet.name}: ${missing.join(" dan ")} kemarin belum dikirim`,
          detail: `${formatDateKey(yesterday)}. Lengkapi atau tandai libur di halaman koreksi.`,
          href: `/super/stock/correction/${outlet.id}?date=${yesterday}`,
          actionLabel: "Periksa",
        },
      ];
    }),
    ...data.openAttendances.map((row): ActionItem => ({
      key: `open-${row.employeeId}-${row.date}`,
      icon: UserX,
      title: `${row.name} belum absen pulang`,
      detail: `${formatDateKey(row.date)}. Lengkapi jam pulang di rincian karyawan.`,
      href: `/super/employees/${row.employeeId}?month=${row.date.slice(0, 7)}`,
      actionLabel: "Lengkapi",
    })),
  ];

  return (
    <>
      <GreetingHeader
        name={user.name}
        description={
          reportsDone === reportsTotal
            ? "Semua laporan karyawan hari ini sudah masuk."
            : `${reportsDone} dari ${reportsTotal} laporan karyawan hari ini sudah masuk.`
        }
        progress={{ done: reportsDone, total: reportsTotal, label: "Laporan hari ini" }}
      />

      <ActionList items={actions} />

      {/* Golden ratio: laporan hari ini (1,618) di kiri, ringkasan bulan berjalan (1) di kanan. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-fib-3 xl:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]">
        <section aria-labelledby="today-title" className="flex flex-col gap-fib-2">
          <h2 id="today-title" className="text-lg">
            Laporan Hari Ini
          </h2>
          <ul className="grid gap-fib-2 md:grid-cols-2">
            {data.outlets.map((outlet) => {
              const day = outlet.days[0];
              const rows: [string, Badge][] = [
                ["Rekap Stok", countToday(day)],
                ["Pemasukan", revenueToday(day)],
              ];
              return (
                <li key={outlet.id} className={cn(cardClass, "flex flex-col gap-fib-2 p-fib-3")}>
                  <h3 className="text-base">{outlet.name}</h3>
                  <dl className="flex flex-col gap-fib-1 text-sm">
                    {rows.map(([term, badge]) => (
                      <div key={term} className="flex items-center justify-between gap-fib-2">
                        <dt className="whitespace-nowrap text-muted-foreground">{term}</dt>
                        <dd>
                          <StatusBadge {...badge} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <Link
                    href={`/super/stock/correction/${outlet.id}`}
                    className="mt-auto inline-flex w-fit items-center gap-1 pt-fib-1 text-sm font-medium text-primary hover:underline"
                  >
                    Lihat rekap stok hari ini
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="month-title" className="flex flex-col gap-fib-2">
          <h2 id="month-title" className="text-lg">
            Ringkasan {monthLabel}
          </h2>
          <div className={cn(cardClass, "flex flex-col gap-fib-3 p-fib-3")}>
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">Laba bersih semua outlet (draf)</p>
              <p
                className={cn(
                  "text-xl font-semibold tabular-nums",
                  netTotal < 0 && "text-destructive",
                )}
              >
                {formatRupiah(netTotal)}
              </p>
            </div>
            <dl className="flex flex-col text-sm">
              {profitLoss.reports.map((report) => (
                <div
                  key={report.warehouseId}
                  className="flex items-center justify-between gap-fib-2 border-t py-fib-1"
                >
                  <dt className="text-muted-foreground">Laba bersih {report.outlet}</dt>
                  <dd
                    className={cn(
                      "font-medium tabular-nums",
                      Number(report.netProfit) < 0 && "text-destructive",
                    )}
                  >
                    {formatRupiah(Number(report.netProfit))}
                  </dd>
                </div>
              ))}
              <SummaryLink
                href="/super/finance/reimbursements"
                term="Reimburse belum dibayar"
                value={formatRupiah(unpaidTotal)}
              />
              <SummaryLink
                href={`/super/stock?status=restock${lowFirst ? `&warehouse=${lowFirst.warehouseId}` : ""}`}
                term="Barang stok rendah atau habis"
                value={`${lowTotal} barang`}
                warning={lowTotal > 0}
              />
            </dl>
            <Link
              href="/super/finance/profit-loss"
              className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Buka Laba Rugi
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      </div>

      <SectionCard title="Riwayat 7 Hari Terakhir">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] border-collapse">
            <thead>
              <tr className="border-b">
                <th scope="col" className={headCell}>
                  Tanggal
                </th>
                {data.outlets.map((outlet) => (
                  <th key={outlet.id} scope="col" className={headCell}>
                    {outlet.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.dates.map((date, index) => (
                <tr key={date} className="border-b last:border-0">
                  <th scope="row" className="h-14 px-fib-2 text-left text-sm font-medium">
                    {date === today ? "Hari ini" : formatDateKey(date)}
                  </th>
                  {data.outlets.map((outlet) => {
                    const day = { ...outlet.days[index], date };
                    return (
                      <td key={outlet.id} className="px-fib-2">
                        <div className="flex flex-wrap items-center gap-fib-1">
                          <Link
                            href={`/super/stock/correction/${outlet.id}?date=${date}`}
                            aria-label={`Rekap stok ${outlet.name} ${formatDateKey(date)}`}
                            className="rounded-full transition-opacity hover:opacity-80"
                          >
                            <StatusBadge
                              {...countTone(day, today, pastDeadline && date === today)}
                            />
                          </Link>
                          {day.count === "holiday" ? null : (
                            <StatusBadge
                              tone={day.revenue === "submitted" ? "done" : "idle"}
                              label={
                                day.revenue === "submitted"
                                  ? "Pemasukan terkirim"
                                  : "Pemasukan belum dikirim"
                              }
                            />
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}

function SummaryLink({
  href,
  term,
  value,
  warning,
}: {
  href: string;
  term: string;
  value: string;
  warning?: boolean;
}) {
  return (
    // Seluruh baris bisa diklik lewat tautan yang menutupi baris (after:inset-0).
    <div className="relative -mx-fib-1 flex items-center justify-between gap-fib-2 rounded-md border-t px-fib-1 py-fib-1 transition-colors hover:bg-surface">
      <dt className="text-muted-foreground">{term}</dt>
      <dd
        className={cn(
          "flex items-center gap-1 font-medium tabular-nums",
          warning && "text-amber-800",
        )}
      >
        <Link href={href} className="after:absolute after:inset-0">
          {value}
        </Link>
        <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden />
      </dd>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-64 rounded-lg bg-black/5" />
      <div className="h-2 rounded-full bg-black/5" />
      <div className="h-24 rounded-xl bg-black/5" />
      <div className="grid gap-fib-3 xl:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]">
        <div className="h-48 rounded-xl bg-black/5" />
        <div className="h-48 rounded-xl bg-black/5" />
      </div>
      <div className="h-64 rounded-xl bg-black/5" />
    </div>
  );
}
