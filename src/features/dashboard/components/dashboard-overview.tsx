import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, ChevronRight, Store, Truck, Warehouse as WarehouseIcon } from "lucide-react";

import { DashboardHeader } from "@/components/layout/dashboard-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { TodayPill } from "@/components/shared/today-pill";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import { formatDayMonthKey, formatQuantity, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import {
  FORECAST_MIN_DAYS,
  getDashboard,
  type Dashboard,
  type Movement,
  type WarehouseDetail,
  type WarehouseSummary,
} from "@/server/services/dashboard-queries";
import { samePeriodLastMonth, todayKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Perkiraan habis dalam hari sebanyak ini atau kurang ditulis merah. ASUMSI, sama dengan batas
// mendesak kedaluwarsa (H-3).
const URGENT_DAYS = 3;

// Dashboard Super Admin sebagai kesimpulan (arahan dosen 17 Desember 2026): tiga kontainer di atas
// (kiriman, lalu stok habis tiap outlet berwarna usahanya), lalu pilihan lokasi untuk barang yang
// paling cepat habis dan pergerakan bulan ini. Rinciannya di halaman Stok, Pemakaian, dan Excel.
export async function DashboardOverview({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const { warehouse } = await searchParams;
  const now = new Date();
  const today = todayKey(now);
  const data = await getDashboard(db, user, today, Number(warehouse) || undefined);
  const outlets = data.stock.filter((row) => !row.central);
  const active = data.detail;

  return (
    <>
      <DashboardHeader
        title="Dashboard"
        progress={{
          ...data.reports,
          label: "Rekap masuk hari ini",
          memoryKey: `progress:rekap:${today}`,
        }}
      >
        <TodayPill date={now} />
      </DashboardHeader>

      <section aria-label="Ringkasan" className="grid grid-cols-3 gap-fib-3">
        <ShipmentCard shipments={data.shipments} />
        {outlets.map((outlet) => (
          <OutletCard key={outlet.id} outlet={outlet} />
        ))}
      </section>

      {active ? (
        <>
          <SegmentedNav
            label="Pilih lokasi"
            active={String(active.id)}
            className="self-start"
            items={data.stock.map((row) => ({
              key: String(row.id),
              label: row.name,
              href: `/super/dashboard?warehouse=${row.id}`,
              icon: row.central ? WarehouseIcon : Store,
              badge: row.out + row.low,
              badgeTone: row.out > 0 ? ("danger" as const) : ("warning" as const),
              badgeLabel: [
                row.out > 0 ? `${row.out} barang habis` : "",
                row.low > 0 ? `${row.low} barang menipis` : "",
              ]
                .filter(Boolean)
                .join(", "),
            }))}
          />
          {/* Golden ratio: barang segera habis (1,618) di kiri, pergerakan bulan ini (1) di kanan. */}
          <div className="grid grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)] items-start gap-fib-3">
            <RunningOutCard summary={active} />
            <MovementCard summary={active} today={today} />
          </div>
        </>
      ) : null}
    </>
  );
}

function CardLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        cardClass,
        "group flex min-w-0 flex-col gap-fib-1 p-fib-3 transition-colors duration-150 ease-out hover:border-foreground/20",
        className,
      )}
    >
      {children}
    </Link>
  );
}

function CardTitle({
  icon: Icon,
  label,
  className,
}: {
  icon: typeof Truck;
  label: string;
  className?: string;
}) {
  return (
    <span className={cn("flex items-center justify-between gap-fib-1", className)}>
      <span className="flex items-center gap-fib-1 font-semibold">
        <Icon className="size-5" aria-hidden />
        {label}
      </span>
      <ChevronRight
        className="size-4 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
        aria-hidden
      />
    </span>
  );
}

function ShipmentCard({ shipments }: { shipments: Dashboard["shipments"] }) {
  const { inTransit, prepared, oldest } = shipments;
  return (
    <CardLink href="/super/stock/shipments">
      <CardTitle icon={Truck} label="Kiriman" className="text-muted-foreground" />
      <p className="mt-fib-1 text-sm">
        <span className="block text-3xl font-semibold">{inTransit}</span>
        sedang di jalan
      </p>
      <p className="mt-auto pt-fib-1 text-sm text-muted-foreground">
        {oldest ? (
          <span className={cn(oldest.days > 0 && "font-medium text-warning")}>
            Terlama ke {oldest.to},{" "}
            {oldest.days > 0 ? `${oldest.days} hari di jalan` : "berangkat hari ini"}
          </span>
        ) : (
          "Semua kiriman sudah diterima"
        )}
        {prepared > 0 ? <span className="block">{prepared} masih disiapkan</span> : null}
      </p>
    </CardLink>
  );
}

// Warna kontainer menurut usaha outletnya; outlet lain (misalnya data uji) memakai kartu putih.
const brandStyle: Record<string, { card: string; text: string }> = {
  Lakuu: { card: "border-lakuu/20 bg-lakuu-soft hover:border-lakuu/50", text: "text-lakuu" },
  Tostii: { card: "border-tostii/20 bg-tostii-soft hover:border-tostii/50", text: "text-tostii" },
};

function OutletCard({ outlet }: { outlet: WarehouseSummary }) {
  const brand = outlet.business ? brandStyle[outlet.business] : undefined;
  return (
    <CardLink href={`/super/stock?warehouse=${outlet.id}&status=restock`} className={brand?.card}>
      <CardTitle icon={Store} label={outlet.name} className={brand?.text} />
      {outlet.opened ? (
        <>
          <p className="mt-fib-1 text-sm">
            <span
              className={cn(
                "block text-3xl font-semibold",
                outlet.out > 0 ? "text-destructive" : brand?.text,
              )}
            >
              {outlet.out}
            </span>
            barang habis
          </p>
          <ul className="mt-auto flex flex-col pt-fib-1 text-sm text-muted-foreground">
            {outlet.out > 0 ? (
              <>
                <li>
                  <span className="font-medium text-foreground">{outlet.sendable}</span> bisa
                  dikirim Pusat
                </li>
                <li>
                  <span className="font-medium text-foreground">{outlet.toBuy}</span> harus dibeli
                </li>
              </>
            ) : null}
            <li>
              {outlet.low > 0 ? (
                <>
                  <span className="font-medium text-warning">{outlet.low}</span> menipis
                </>
              ) : (
                "Tidak ada yang menipis"
              )}
            </li>
          </ul>
        </>
      ) : (
        <p className="mt-auto text-sm text-muted-foreground">Belum ada stok awal</p>
      )}
    </CardLink>
  );
}

function RunningOutCard({ summary }: { summary: WarehouseDetail }) {
  return (
    <SectionCard
      title="Segera habis"
      action={
        <Link
          href={`/super/stock?warehouse=${summary.id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Lihat semua stok
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {!summary.opened ? (
        <p className="text-sm text-muted-foreground">{summary.name} belum punya stok awal.</p>
      ) : summary.runningOut.length === 0 ? (
        <p className="text-sm text-muted-foreground">Semua barang {summary.name} sudah habis.</p>
      ) : (
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className={headRow}>
              <th scope="col" className={cn(headCell, "w-1/2")}>
                Barang
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Sisa
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Habis dalam
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.runningOut.map((row) => (
              <tr key={row.itemId} className="border-b last:border-0">
                <td className={cn(bodyCell, "truncate")}>{row.name}</td>
                <td className={cn(bodyCell, numberCell)}>
                  {formatQuantity(Number(row.stock), formatUnit(row.unit))}
                </td>
                <td
                  className={cn(
                    bodyCell,
                    numberCell,
                    row.daysLeft !== null &&
                      row.daysLeft <= URGENT_DAYS &&
                      "font-medium text-destructive",
                  )}
                >
                  {row.daysLeft === null
                    ? "–"
                    : row.daysLeft === 0
                      ? "Hari ini"
                      : `${row.daysLeft} hari`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {summary.opened && !summary.forecastReady ? (
        <p className="text-sm text-muted-foreground">
          Perkiraan muncul setelah {FORECAST_MIN_DAYS} hari data.
        </p>
      ) : null}
    </SectionCard>
  );
}

function MovementCard({ summary, today }: { summary: WarehouseDetail; today: string }) {
  return (
    <SectionCard
      title="Pergerakan bulan ini"
      action={
        <Link
          href={`/super/stock/usage?warehouse=${summary.id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Pemakaian
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {summary.movement ? (
        <MovementBody movement={summary.movement} today={today} />
      ) : (
        <p className="text-sm text-muted-foreground">{summary.name} belum punya stok awal.</p>
      )}
    </SectionCard>
  );
}

function MovementBody({ movement, today }: { movement: Movement; today: string }) {
  const last = samePeriodLastMonth(today);
  const period = (from: string, to: string) =>
    from === to ? formatDayMonthKey(from) : `${Number(from.slice(8))}–${formatDayMonthKey(to)}`;
  const rows = [
    {
      label: "Paling sering keluar",
      value: movement.mostFrequent
        ? `${movement.mostFrequent.name} · ${movement.mostFrequent.days} hari`
        : "–",
    },
    {
      label: "Paling naik dari bulan lalu",
      value: movement.topRise ? `${movement.topRise.name} · +${movement.topRise.percent}%` : "–",
    },
    { label: "Tidak keluar sama sekali", value: `${movement.idle} barang` },
  ];
  return (
    <>
      <div>
        <p className="text-xl font-semibold">{movement.moving} barang keluar</p>
        <p className="text-sm text-muted-foreground">
          {period(`${today.slice(0, 7)}-01`, today)}
          {movement.previousMoving !== null
            ? ` · ${period(last.from, last.to)}: ${movement.previousMoving} barang`
            : ""}
        </p>
      </div>
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div key={row.label} className="border-t py-fib-2 last:pb-0">
            <dt className="text-sm text-muted-foreground">{row.label}</dt>
            <dd className="truncate font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-64 rounded-lg bg-black/5" />
      <div className="h-2 rounded-full bg-black/5" />
      <div className="grid grid-cols-3 gap-fib-3">
        <div className="h-44 rounded-xl bg-black/5" />
        <div className="h-44 rounded-xl bg-black/5" />
        <div className="h-44 rounded-xl bg-black/5" />
      </div>
      <div className="h-11 w-80 rounded-lg bg-black/5" />
      <div className="grid grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)] gap-fib-3">
        <div className="h-80 rounded-xl bg-black/5" />
        <div className="h-80 rounded-xl bg-black/5" />
      </div>
    </div>
  );
}
