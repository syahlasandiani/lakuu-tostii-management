import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Store, Warehouse as WarehouseIcon } from "lucide-react";

import { DashboardHeader } from "@/components/layout/dashboard-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { StatGroup, StatTile } from "@/components/shared/stat-tile";
import { TodayPill } from "@/components/shared/today-pill";
import { bodyCell, headCell, headRow } from "@/components/shared/table-styles";
import {
  formatClock,
  formatDateKey,
  formatDayMonthKey,
  formatRupiah,
  weekdayOfKey,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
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

// Dashboard Super Admin (spesifikasi 5.3): judul beserta kemajuan rekap stok hari ini, angka stok
// bulan berjalan, stok rendah per lokasi, dan rekap per outlet. Hal yang perlu ditindaklanjuti
// cukup di lonceng notifikasi (permintaan pengguna 26 November 2026).
export async function DashboardOverview() {
  const user = await requirePageUser("super_admin");
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const now = new Date();
  const today = todayKey(now);
  const pastDeadline = clockKey(now) >= DAILY_DEADLINE;
  const { label: monthLabel } = monthFromParam(today.slice(0, 7));
  const data = await getDashboard(db, user, today);
  const lowTotal = data.lowStock.reduce((sum, row) => sum + row.count, 0);
  const lowFirst = data.lowStock.find((row) => row.count > 0);
  const lowLocations = data.lowStock.filter((row) => row.count > 0).length;
  // Angka bulan berjalan dihitung sampai hari ini, jadi periodenya ditulis lengkap: "1–21 November 2026".
  const dayOfMonth = Number(today.slice(8, 10));
  const period = dayOfMonth === 1 ? `1 ${monthLabel}` : `1–${dayOfMonth} ${monthLabel}`;

  // Kemajuan rekap stok hari ini (libur dihitung selesai).
  const reportsTotal = data.outlets.length;
  const reportsDone = data.outlets.filter((outlet) => outlet.days[0].count !== "open").length;

  return (
    <>
      <DashboardHeader
        title="Dashboard"
        progress={{
          done: reportsDone,
          total: reportsTotal,
          label: "Rekap masuk hari ini",
          memoryKey: `progress:rekap:${today}`,
        }}
      >
        <TodayPill date={now} />
      </DashboardHeader>

      {/* Satu angka utama (stok rendah, yang paling perlu ditindaklanjuti) dan tiga angka pendukung. */}
      <section
        aria-label={`Ringkasan ${period}`}
        className="grid grid-cols-[minmax(0,1fr)] gap-fib-3 lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]"
      >
        <StatTile
          size="hero"
          label="Stok rendah atau habis"
          value={`${lowTotal} barang`}
          note={
            lowTotal > 0
              ? `Di ${lowLocations} dari ${data.lowStock.length} lokasi`
              : `Semua ${data.lowStock.length} lokasi di atas minimum`
          }
          tone={lowTotal > 0 ? "warning" : undefined}
          href={`/super/stock?status=restock${lowFirst ? `&warehouse=${lowFirst.warehouseId}` : ""}`}
        />
        <StatGroup>
          <StatTile
            grouped
            label="Kiriman belum diterima"
            value={`${data.inTransit} kiriman`}
            tone={data.inTransit > 0 ? "warning" : undefined}
            href="/super/stock/shipments"
          />
          <StatTile
            grouped
            label={`Pembelian ${period}`}
            value={formatRupiah(Number(data.month.purchaseTotal))}
            note={`${data.month.purchases} pembelian`}
            href="/super/stock/purchases"
          />
          <StatTile
            grouped
            label={`Pengiriman ${period}`}
            value={`${data.month.shipments} kiriman`}
            href="/super/stock/shipments"
          />
        </StatGroup>
      </section>

      {/* Golden ratio: stok rendah per lokasi (1,618) di kiri, rekap hari ini (1) di kanan. Kolom dan
          jaraknya sama dengan ringkasan di atas supaya tepinya segaris; kedua kartu sama tinggi. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-fib-3 lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]">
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
                  href={`/super/stock/counts/${outlet.id}`}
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
        {/* HP: satu baris per tanggal, outlet bertumpuk di kanan, supaya tidak perlu digeser. */}
        <ul className="flex flex-col sm:hidden">
          {data.dates.map((date, index) => (
            <li
              key={date}
              className="flex items-start justify-between gap-fib-2 border-b py-fib-2 first:pt-0 last:border-0 last:pb-0"
            >
              <p className="flex flex-col">
                <span className="text-sm font-medium">
                  {date === today ? "Hari ini" : formatDayMonthKey(date)}
                </span>
                <span className="text-xs text-muted-foreground">{weekdayOfKey(date)}</span>
              </p>
              <ul className="flex flex-col items-end gap-fib-1">
                {data.outlets.map((outlet) => {
                  const day = { ...outlet.days[index], date };
                  const status = countTone(day, today, pastDeadline && date === today);
                  return (
                    <li key={outlet.id}>
                      <Link
                        href={`/super/stock/counts/${outlet.id}?date=${date}`}
                        className="relative flex items-center gap-fib-1 text-sm"
                      >
                        <span className="text-muted-foreground">{outlet.name}</span>
                        <StatusBadge {...status} />
                        <span className="sr-only">, rekap stok {formatDateKey(date)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[28rem] border-collapse">
            <thead>
              <tr className={headRow}>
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
                  {/* Tanggal dan nama hari bertumpuk seperti di HP; tanpa patah baris, supaya
                      "27 November" tidak terpotong saat kolom outlet banyak. */}
                  <th
                    scope="row"
                    className={cn(bodyCell, "text-left font-medium whitespace-nowrap")}
                  >
                    {date === today ? "Hari ini" : formatDayMonthKey(date)}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {weekdayOfKey(date)}
                    </span>
                  </th>
                  {data.outlets.map((outlet) => {
                    const day = { ...outlet.days[index], date };
                    const status = countTone(day, today, pastDeadline && date === today);
                    return (
                      <td key={outlet.id} className={bodyCell}>
                        {/* relative: teks khusus pembaca layar tetap di dalam tabel yang bisa
                            digeser, tidak melebarkan halaman. */}
                        <Link
                          href={`/super/stock/counts/${outlet.id}?date=${date}`}
                          className="relative inline-flex rounded-full transition-opacity hover:opacity-80"
                        >
                          <StatusBadge {...status} />
                          <span className="sr-only">
                            , rekap stok {outlet.name} {formatDateKey(date)}
                          </span>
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
