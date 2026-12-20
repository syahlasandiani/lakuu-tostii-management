import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, ChevronRight, Store, Truck, Warehouse as WarehouseIcon } from "lucide-react";

import { DashboardHeader } from "@/components/layout/dashboard-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { StatusBadge } from "@/components/shared/status-badge";
import { TodayPill } from "@/components/shared/today-pill";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import { formatQuantity, formatUnit } from "@/lib/format";
import { stockStatusLabel } from "@/features/stock/lib/stock-status";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import {
  getDashboard,
  type Dashboard,
  type UsageRank,
  type WarehouseDetail,
  type WarehouseSummary,
} from "@/server/services/dashboard-queries";
import { todayKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Perkiraan habis dalam hari sebanyak ini atau kurang ditulis merah. ASUMSI, sama dengan batas
// mendesak kedaluwarsa (H-3).
const URGENT_DAYS = 3;

// Dashboard Super Admin sebagai kesimpulan (arahan dosen 17 dan 18 Desember 2026), disusun dari
// yang paling mendesak: kiriman yang belum diterima dan barang habis di tiap outlet (berwarna
// usahanya), rekap hari ini, lalu untuk lokasi yang dipilih barang yang segera habis, jumlah stok,
// dan barang yang paling sering dan paling jarang keluar. Rinciannya di halaman Stok dan Excel.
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
  const activeSummary = data.stock.find((row) => row.id === active?.id);

  return (
    <>
      <DashboardHeader title="Dashboard">
        <TodayPill date={now} />
      </DashboardHeader>

      <section aria-label="Perlu perhatian" className="flex flex-col gap-fib-2">
        <div className="grid grid-cols-3 gap-fib-3">
          <ShipmentCard shipments={data.shipments} />
          {outlets.map((outlet) => (
            <OutletCard key={outlet.id} outlet={outlet} />
          ))}
        </div>
        <ReportStrip reports={data.reports} />
      </section>

      {active && activeSummary ? (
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
          {/* Golden ratio: barang segera habis (1,618) di kiri, jumlah stok (1) di kanan. */}
          <div className="grid grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)] items-start gap-fib-3">
            <RunningOutCard summary={active} />
            <StockLevelCard summary={activeSummary} />
          </div>
          {active.movement ? (
            <div className="grid grid-cols-2 items-start gap-fib-3">
              <RankCard
                title={`Paling sering ${activeSummary.central ? "dikirim" : "dipakai"}`}
                rows={active.movement.frequent}
                empty={`Belum ada barang yang ${activeSummary.central ? "dikirim" : "dipakai"} bulan ini.`}
                warehouseId={active.id}
              />
              <RankCard
                title={`Paling jarang ${activeSummary.central ? "dikirim" : "dipakai"}`}
                rows={active.movement.rare}
                empty="Semua barang sudah tampil di daftar paling sering."
                warehouseId={active.id}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}

// Rekap stok hari ini per outlet, ditulis dengan nama outletnya supaya langsung terbaca siapa yang
// belum mengirim (bukan "1 dari 2").
function ReportStrip({ reports }: { reports: Dashboard["reports"] }) {
  if (reports.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-fib-1 text-sm">
      <span className="text-muted-foreground">Rekap stok hari ini</span>
      {reports.map((report) => (
        <StatusBadge
          key={report.id}
          tone={
            report.status === "completed"
              ? "done"
              : report.status === "holiday"
                ? "holiday"
                : "pending"
          }
          label={`${report.name}: ${
            report.status === "completed"
              ? "terkirim"
              : report.status === "holiday"
                ? "libur"
                : "belum dikirim"
          }`}
        />
      ))}
    </div>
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

// Judul kontainer: ikon dalam bulatan berwarna, nama, dan panah.
function CardTitle({
  icon: Icon,
  label,
  chip,
  className,
}: {
  icon: typeof Truck;
  label: string;
  chip: string;
  className?: string;
}) {
  return (
    <span className={cn("flex items-center justify-between gap-fib-1", className)}>
      <span className="flex items-center gap-fib-2 font-semibold">
        <span className={cn("flex size-9 items-center justify-center rounded-full", chip)}>
          <Icon className="size-[1.125rem]" aria-hidden />
        </span>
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
      <CardTitle icon={Truck} label="Kiriman" chip="bg-latte text-latte-foreground" />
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

// Warna kontainer menurut usaha outletnya: latar pastel, aksen di ikon dan nama. Outlet lain
// (misalnya data uji) memakai kartu putih.
const brandStyle: Record<string, { card: string; chip: string; text: string }> = {
  Lakuu: {
    card: "border-lakuu/25 bg-lakuu-soft hover:border-lakuu/60",
    chip: "bg-lakuu text-white",
    text: "text-lakuu-foreground",
  },
  Tostii: {
    card: "border-tostii/25 bg-tostii-soft hover:border-tostii/60",
    chip: "bg-tostii text-white",
    text: "text-tostii-foreground",
  },
};

function OutletCard({ outlet }: { outlet: WarehouseSummary }) {
  const brand = outlet.business ? brandStyle[outlet.business] : undefined;
  return (
    <CardLink href={`/super/stock?warehouse=${outlet.id}&status=restock`} className={brand?.card}>
      <CardTitle
        icon={Store}
        label={outlet.name}
        chip={brand?.chip ?? "bg-latte text-latte-foreground"}
        className={brand?.text}
      />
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
          {outlet.out > 0 ? (
            <p className="truncate text-sm font-medium text-destructive">
              {outlet.outNames.join(", ")}
              {outlet.out > outlet.outNames.length
                ? `, +${outlet.out - outlet.outNames.length} lainnya`
                : ""}
            </p>
          ) : null}
          <ul className="mt-auto flex flex-col pt-fib-1 text-sm text-muted-foreground">
            {outlet.out > 0 ? (
              <li>
                <span className="font-medium text-foreground">{outlet.sendable}</span> bisa dikirim
                Pusat, <span className="font-medium text-foreground">{outlet.toBuy}</span> harus
                dibeli
              </li>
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
    </SectionCard>
  );
}

// Jumlah stok lokasi yang dipilih menurut status, dengan warna yang sama seperti di halaman Stok.
function StockLevelCard({ summary }: { summary: WarehouseSummary }) {
  const rows = [
    {
      label: stockStatusLabel.out_of_stock,
      value: summary.out,
      tone: "text-destructive",
      dot: "bg-destructive",
    },
    {
      label: stockStatusLabel.low_stock,
      value: summary.low,
      tone: "text-warning",
      dot: "bg-warning-strong",
    },
    {
      label: stockStatusLabel.in_stock,
      value: summary.available,
      tone: "text-success",
      dot: "bg-success",
    },
  ];
  return (
    <SectionCard
      title="Jumlah stok"
      action={
        <Link
          href={`/super/stock?warehouse=${summary.id}&status=restock`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Lihat yang perlu diisi
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {summary.opened ? (
        <dl className="flex flex-col">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between border-t py-fib-2 first:border-0 first:pt-0 last:pb-0"
            >
              <dt className="flex items-center gap-fib-1 text-sm">
                <span className={cn("size-2 rounded-full", row.dot)} aria-hidden />
                {row.label}
              </dt>
              <dd className={cn("text-xl font-semibold", row.value > 0 && row.tone)}>
                {row.value}
                <span className="ml-1 text-sm font-normal text-muted-foreground">barang</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">{summary.name} belum punya stok awal.</p>
      )}
    </SectionCard>
  );
}

// Lima barang teratas: berapa hari barang itu keluar bulan ini dan jumlah totalnya. Rinciannya di
// halaman Pemakaian dan Excel.
function RankCard({
  title,
  rows,
  empty,
  warehouseId,
}: {
  title: string;
  rows: UsageRank[];
  empty: string;
  warehouseId: number;
}) {
  return (
    <SectionCard
      title={title}
      action={
        <Link
          href={`/super/stock/usage?warehouse=${warehouseId}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Rincian
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">{title} bulan ini</caption>
          <thead>
            <tr className={headRow}>
              <th scope="col" className={cn(headCell, "w-1/2")}>
                Barang
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Hari keluar
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Jumlah
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.itemId} className="border-b last:border-0">
                <td className={cn(bodyCell, "truncate")}>{row.name}</td>
                <td className={cn(bodyCell, numberCell)}>
                  {row.days === 0 ? "Tidak keluar" : `${row.days} hari`}
                </td>
                <td className={cn(bodyCell, numberCell)}>
                  {row.days === 0 ? "–" : formatQuantity(Number(row.total), formatUnit(row.unit))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SectionCard>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-64 rounded-lg bg-black/5" />
      <div className="grid grid-cols-3 gap-fib-3">
        <div className="h-44 rounded-xl bg-black/5" />
        <div className="h-44 rounded-xl bg-black/5" />
        <div className="h-44 rounded-xl bg-black/5" />
      </div>
      <div className="h-7 w-96 rounded-full bg-black/5" />
      <div className="h-11 w-80 rounded-lg bg-black/5" />
      <div className="grid grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)] gap-fib-3">
        <div className="h-80 rounded-xl bg-black/5" />
        <div className="h-80 rounded-xl bg-black/5" />
      </div>
      <div className="grid grid-cols-2 gap-fib-3">
        <div className="h-80 rounded-xl bg-black/5" />
        <div className="h-80 rounded-xl bg-black/5" />
      </div>
    </div>
  );
}
