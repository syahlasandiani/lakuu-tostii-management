import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";

import { GreetingHeader } from "@/components/layout/greeting-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { StatTile } from "@/components/shared/stat-tile";
import { TodayPill } from "@/components/shared/today-pill";
import { bodyCell, headCell } from "@/components/shared/table-styles";
import { ActionList } from "@/features/dashboard/components/action-list";
import { RevenueChart, type RevenuePoint } from "@/features/dashboard/components/revenue-chart";
import { toActionItem } from "@/features/dashboard/lib/attention";
import { formatClock, formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getAttentionItems } from "@/server/services/attention";
import { getDashboard, revenueBetween, type DayReport } from "@/server/services/dashboard-queries";
import { computeProfitLossAll } from "@/server/services/profit-loss";
import { clockKey, monthFromParam, samePeriodLastMonth, todayKey } from "@/server/time";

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

// Dashboard Super Admin (spesifikasi 5.3), dengan pola yang sama seperti dashboard karyawan:
// sapaan, hal yang perlu ditindaklanjuti, angka bulan berjalan, grafik pemasukan, laporan hari ini.
export async function DashboardOverview() {
  const user = await requirePageUser("super_admin");
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const now = new Date();
  const today = todayKey(now);
  const pastDeadline = clockKey(now) >= DAILY_DEADLINE;
  const { month, label: monthLabel } = monthFromParam(today.slice(0, 7));
  const previousRange = samePeriodLastMonth(today);
  const [data, profitLoss, attention, previousRevenue] = await Promise.all([
    getDashboard(db, user, today),
    computeProfitLossAll(db, user, month),
    getAttentionItems(db, user, today),
    revenueBetween(db, user, previousRange.from, previousRange.to),
  ]);
  const lowTotal = data.lowStock.reduce((sum, row) => sum + row.count, 0);
  const lowFirst = data.lowStock.find((row) => row.count > 0);
  const unpaidTotal = data.unpaid.reduce((sum, row) => sum + Number(row.amount), 0);
  const netTotal = profitLoss.reports.reduce((sum, report) => sum + Number(report.netProfit), 0);
  const revenueTotal = profitLoss.reports.reduce(
    (sum, report) => sum + Number(report.revenue.total),
    0,
  );

  // Pemasukan harian 7 hari terakhir, urut dari yang terlama.
  const chartPoints: RevenuePoint[] = data.dates
    .map((date, index) => ({
      date,
      label: date === today ? "Hari ini" : formatDateKey(date).split(" ").slice(0, 2).join(" "),
      longLabel: formatDateKey(date),
      total: data.outlets.reduce(
        (sum, outlet) => sum + Number(outlet.days[index].revenueTotal ?? 0),
        0,
      ),
      outlets: data.outlets.map((outlet) => ({
        name: outlet.name,
        amount:
          outlet.days[index].revenueTotal === null ? null : Number(outlet.days[index].revenueTotal),
      })),
    }))
    .reverse();

  // Kemajuan laporan hari ini: rekap stok dan pemasukan setiap outlet (libur dihitung selesai).
  const reportsTotal = data.outlets.length * 2;
  const reportsDone = data.outlets.reduce((sum, outlet) => {
    const day = outlet.days[0];
    return sum + Number(day.count !== "open") + Number(day.revenue !== "open");
  }, 0);

  // Hal yang sudah lewat waktunya, masing-masing dengan tautan langsung (sama dengan lonceng).
  const actions = attention.map(toActionItem);

  // Pemasukan bulan ini dibanding tanggal yang sama bulan lalu (1 sampai hari ini).
  const revenueTrend =
    previousRevenue > 0
      ? {
          percent: ((revenueTotal - previousRevenue) / previousRevenue) * 100,
          label: "dari bulan lalu",
        }
      : undefined;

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
      >
        <TodayPill date={now} />
      </GreetingHeader>

      <ActionList items={actions} />

      <section
        aria-label={`Ringkasan ${monthLabel}`}
        className="grid gap-fib-2 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          label={`Pemasukan ${monthLabel}`}
          value={formatRupiah(revenueTotal)}
          trend={revenueTrend}
          href="/super/finance/revenue"
        />
        <StatTile
          label={`Laba bersih ${monthLabel}`}
          value={formatRupiah(netTotal)}
          note="Draf"
          tone={netTotal < 0 ? "danger" : undefined}
          href="/super/finance/profit-loss"
        />
        <StatTile
          label="Reimburse belum dibayar"
          value={formatRupiah(unpaidTotal)}
          href="/super/finance/reimbursements"
        />
        <StatTile
          label="Stok rendah atau habis"
          value={`${lowTotal} barang`}
          tone={lowTotal > 0 ? "warning" : undefined}
          href={`/super/stock?status=restock${lowFirst ? `&warehouse=${lowFirst.warehouseId}` : ""}`}
        />
      </section>

      {/* Golden ratio: grafik pemasukan (1,618) di kiri, laporan hari ini (1) di kanan. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-fib-3 xl:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]">
        <SectionCard
          title="Pemasukan 7 Hari Terakhir"
          action={
            <Link
              href="/super/finance/revenue"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Rincian
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          }
        >
          <RevenueChart points={chartPoints} />
        </SectionCard>

        <SectionCard title="Laporan Hari Ini">
          <ul className="flex flex-col">
            {data.outlets.map((outlet) => {
              const day = outlet.days[0];
              const rows: [string, Badge][] = [
                ["Rekap Stok", countToday(day)],
                ["Pemasukan", revenueToday(day)],
              ];
              return (
                <li
                  key={outlet.id}
                  className="flex flex-col gap-fib-1 border-b py-fib-2 first:pt-0 last:border-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-fib-2">
                    <h3 className="text-base">{outlet.name}</h3>
                    <Link
                      href={`/super/stock/correction/${outlet.id}`}
                      aria-label={`Lihat rekap stok hari ini ${outlet.name}`}
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      Lihat rekap
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </div>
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
                </li>
              );
            })}
          </ul>
        </SectionCard>
      </div>

      <SectionCard title="Riwayat 7 Hari Terakhir">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] border-collapse">
            <thead>
              <tr className="bg-surface">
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
                  <th scope="row" className={cn(bodyCell, "text-left font-medium")}>
                    {date === today ? "Hari ini" : formatDateKey(date)}
                  </th>
                  {data.outlets.map((outlet) => {
                    const day = { ...outlet.days[index], date };
                    return (
                      <td key={outlet.id} className={bodyCell}>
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
