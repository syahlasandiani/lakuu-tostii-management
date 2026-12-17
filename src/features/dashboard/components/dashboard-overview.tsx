import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Store, Warehouse as WarehouseIcon } from "lucide-react";

import { DashboardHeader } from "@/components/layout/dashboard-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { StatTile } from "@/components/shared/stat-tile";
import { TodayPill } from "@/components/shared/today-pill";
import { bodyCell, headCell, headRow } from "@/components/shared/table-styles";
import { countStatus, DAILY_DEADLINE } from "@/lib/count-status";
import { formatDateKey, formatDayMonthKey, formatRupiah, weekdayOfKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getDashboard } from "@/server/services/dashboard-queries";
import { clockKey, monthFromParam, todayKey } from "@/server/time";

// Dashboard Super Admin (spesifikasi 5.3): judul beserta kemajuan rekap stok hari ini, empat angka
// ringkas, rekap stok 7 hari per outlet, dan stok rendah per lokasi. Hal yang perlu ditindaklanjuti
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

      {/* Tiga angka ringkas sebaris: yang perlu tindakan dulu (berlatar kuning bila ada), lalu angka
          bulan berjalan. Stok rendah tidak diulang di sini; rinciannya di kartu Stok Rendah per Lokasi. */}
      <section aria-label={`Ringkasan ${period}`} className="grid grid-cols-3 gap-fib-3">
        <StatTile
          label="Kiriman belum diterima"
          value={`${data.inTransit} kiriman`}
          tone={data.inTransit > 0 ? "warning" : undefined}
          href="/super/stock/shipments"
        />
        <StatTile
          label="Pembelian bulan ini"
          value={formatRupiah(Number(data.month.purchaseTotal))}
          note={`${data.month.purchases} pembelian · ${period}`}
          href="/super/stock/purchases"
        />
        <StatTile
          label="Pengiriman bulan ini"
          value={`${data.month.shipments} kiriman`}
          note={period}
          href="/super/stock/shipments"
        />
      </section>

      {/* Golden ratio: rekap stok 7 hari (1,618, termasuk hari ini) di kiri, stok rendah per lokasi
          (1) di kanan. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-fib-3 lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]">
        <SectionCard title="Rekap Stok 7 Hari Terakhir">
          <div className="overflow-x-auto">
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
                    {/* Tanggal dan nama hari bertumpuk; tanpa patah baris, supaya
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
                      const day = outlet.days[index];
                      const status = countStatus(
                        { date, status: day.count, noChange: day.noChange },
                        today,
                        pastDeadline,
                      );
                      return (
                        <td key={outlet.id} className={bodyCell}>
                          {/* Hanya rekap terkirim (bisa dikoreksi) dan libur (bisa dibatalkan) yang
                            membuka halaman koreksi; rekap yang belum dikirim tidak punya langkah
                            lanjutan bagi Super Admin. relative: teks khusus pembaca layar tetap di
                            dalam tabel yang bisa digeser, tidak melebarkan halaman. */}
                          {day.count === "open" ? (
                            <StatusBadge {...status} />
                          ) : (
                            <Link
                              href={`/super/stock/counts/${outlet.id}?date=${date}`}
                              className="relative inline-flex rounded-full transition-opacity hover:opacity-80"
                            >
                              <StatusBadge {...status} />
                              <span className="sr-only">
                                , rekap stok {outlet.name} {formatDateKey(date)}
                              </span>
                            </Link>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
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
                    {/* Kuning untuk stok rendah; merah hanya bila ada barang yang habis. */}
                    <StatusBadge
                      tone={row.out > 0 ? "late" : row.count > 0 ? "pending" : "done"}
                      label={
                        row.count === 0
                          ? "Aman"
                          : row.out > 0
                            ? `${row.count} barang · ${row.out} habis`
                            : `${row.count} barang`
                      }
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      </div>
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
