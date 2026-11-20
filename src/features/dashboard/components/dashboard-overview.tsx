import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Store, Warehouse as WarehouseIcon } from "lucide-react";

import { GreetingHeader } from "@/components/layout/greeting-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { StatTile } from "@/components/shared/stat-tile";
import { TodayPill } from "@/components/shared/today-pill";
import { bodyCell, headCell } from "@/components/shared/table-styles";
import { ActionList } from "@/features/dashboard/components/action-list";
import { toActionItem } from "@/features/dashboard/lib/attention";
import { formatClock, formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getAttentionItems } from "@/server/services/attention";
import { getDashboard, type DayReport } from "@/server/services/dashboard-queries";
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

// Dashboard Super Admin (spesifikasi 5.3): sapaan beserta kemajuan rekap stok hari ini, hal yang
// perlu ditindaklanjuti, angka stok bulan berjalan, stok rendah per lokasi, dan rekap per outlet.
export async function DashboardOverview() {
  const user = await requirePageUser("super_admin");
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const now = new Date();
  const today = todayKey(now);
  const pastDeadline = clockKey(now) >= DAILY_DEADLINE;
  const { label: monthLabel } = monthFromParam(today.slice(0, 7));
  const [data, attention] = await Promise.all([
    getDashboard(db, user, today),
    getAttentionItems(db, user, today),
  ]);
  const lowTotal = data.lowStock.reduce((sum, row) => sum + row.count, 0);
  const lowFirst = data.lowStock.find((row) => row.count > 0);

  // Kemajuan rekap stok hari ini (libur dihitung selesai).
  const reportsTotal = data.outlets.length;
  const reportsDone = data.outlets.filter((outlet) => outlet.days[0].count !== "open").length;

  // Hal yang sudah lewat waktunya, masing-masing dengan tautan langsung (sama dengan lonceng).
  const actions = attention.map(toActionItem);

  return (
    <>
      <GreetingHeader
        name={user.name}
        description={
          reportsDone === reportsTotal
            ? "Semua rekap stok outlet hari ini sudah masuk."
            : `${reportsDone} dari ${reportsTotal} rekap stok outlet hari ini sudah masuk.`
        }
        progress={{ done: reportsDone, total: reportsTotal, label: "Rekap stok hari ini" }}
      >
        <TodayPill date={now} />
      </GreetingHeader>

      <ActionList items={actions} />

      <section
        aria-label={`Ringkasan ${monthLabel}`}
        className="grid gap-fib-2 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          label="Stok rendah atau habis"
          value={`${lowTotal} barang`}
          tone={lowTotal > 0 ? "warning" : undefined}
          href={`/super/stock?status=restock${lowFirst ? `&warehouse=${lowFirst.warehouseId}` : ""}`}
        />
        <StatTile
          label="Kiriman belum diterima"
          value={`${data.inTransit} kiriman`}
          tone={data.inTransit > 0 ? "warning" : undefined}
          href="/super/stock/shipments"
        />
        <StatTile
          label={`Pembelian ${monthLabel}`}
          value={formatRupiah(Number(data.month.purchaseTotal))}
          note={`${data.month.purchases} pembelian`}
          href="/super/stock/purchases"
        />
        <StatTile
          label={`Pengiriman ${monthLabel}`}
          value={`${data.month.shipments} kiriman`}
          href="/super/stock/shipments"
        />
      </section>

      {/* Golden ratio: stok rendah per lokasi (1,618) di kiri, rekap hari ini (1) di kanan. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-fib-3 xl:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]">
        <SectionCard
          title="Stok Rendah per Lokasi"
          action={
            <Link
              href="/super/stock?status=restock"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Lihat stok
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          }
        >
          <ul className="flex flex-col">
            {data.lowStock.map((row) => {
              const Icon = row.central ? WarehouseIcon : Store;
              return (
                <li key={row.warehouseId} className="border-b last:border-0">
                  <Link
                    href={`/super/stock?status=restock&warehouse=${row.warehouseId}`}
                    className="flex items-center justify-between gap-fib-2 py-fib-2 transition-colors hover:text-primary"
                  >
                    <span className="flex items-center gap-fib-2">
                      <span className="flex size-10 items-center justify-center rounded-full bg-surface text-muted-foreground">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="font-medium">{row.name}</span>
                    </span>
                    <StatusBadge
                      tone={row.count > 0 ? "late" : "done"}
                      label={row.count > 0 ? `${row.count} barang di bawah minimum` : "Aman"}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </SectionCard>

        <SectionCard title="Rekap Stok Hari Ini">
          <ul className="flex flex-col">
            {data.outlets.map((outlet) => (
              <li
                key={outlet.id}
                className="flex flex-col gap-fib-1 border-b py-fib-2 first:pt-0 last:border-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-fib-2">
                  <h3 className="text-base">{outlet.name}</h3>
                  <StatusBadge {...countToday(outlet.days[0])} />
                </div>
                <Link
                  href={`/super/stock/correction/${outlet.id}`}
                  aria-label={`Lihat rekap stok hari ini ${outlet.name}`}
                  className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  Lihat rekap
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <SectionCard title="Rekap Stok 7 Hari Terakhir">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] border-collapse">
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
                        <Link
                          href={`/super/stock/correction/${outlet.id}?date=${date}`}
                          aria-label={`Rekap stok ${outlet.name} ${formatDateKey(date)}`}
                          className="inline-flex rounded-full transition-opacity hover:opacity-80"
                        >
                          <StatusBadge {...countTone(day, today, pastDeadline && date === today)} />
                        </Link>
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
