import Link from "next/link";
import { Info, Lock, PackagePlus, Store, Truck, Warehouse as WarehouseIcon } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { Button } from "@/components/ui/button";
import { CloseMonthButton } from "@/features/stock/components/close-month-button";
import { StockComparison } from "@/features/stock/components/stock-comparison";
import { StockSummary } from "@/features/stock/components/stock-summary";
import { StockTable } from "@/features/stock/components/stock-table";
import { StockUsage } from "@/features/stock/components/stock-usage";
import { MonthForm } from "@/components/shared/month-form";
import { toStockRows } from "@/features/stock/lib/rows";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getStockComparison, getStockUsage, getSuperStock } from "@/server/dto/stock";
import { warehousesWithoutHistory } from "@/server/services/counts";
import { isMonthClosed } from "@/server/services/periods";
import { monthFromParam, todayKey, type DateKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Tab Stok untuk Super Admin (spesifikasi 5.3): stok per lokasi beserta nilai rupiahnya.
export async function SuperStockOverview({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  const { warehouse, q, view, status, month: monthParam } = await searchParams;
  const compare = view === "compare";
  const usage = view === "usage";
  // Kata kunci dari pencarian di bilah atas.
  const initialQuery = typeof q === "string" ? q : "";
  // ?status=restock dari Dashboard: langsung tampilkan barang menipis dan habis.
  const initialStatus = status === "restock" ? "restock" : "all";
  const today = todayKey();

  const warehouses = await db.warehouse.findMany({ orderBy: [{ type: "asc" }, { id: "asc" }] });
  const active = warehouses.find((item) => String(item.id) === warehouse) ?? warehouses[0];
  const [stocks, withoutHistory] = await Promise.all([
    Promise.all(warehouses.map((item) => getSuperStock(db, user, item.id, today))),
    warehousesWithoutHistory(db),
  ]);
  const rows = toStockRows(stocks[warehouses.indexOf(active)]);
  // Jumlah barang menipis (di bawah stok minimum) di setiap lokasi, untuk lencana pilihan lokasi.
  const lowCounts = Object.fromEntries(
    warehouses.map((item, index) => [
      String(item.id),
      toStockRows(stocks[index]).filter((row) => row.quantity < row.minStock).length,
    ]),
  );
  const activeWithoutHistory = withoutHistory.some((item) => item.id === active.id);

  const viewKey = compare ? "compare" : usage ? "usage" : "now";
  // Laporan pemakaian per bulan; bulan berjalan dihitung sampai hari ini.
  const period = monthFromParam(monthParam);
  const usageTo = (period.to < today ? period.to : today) as DateKey;
  // Akhiri bulan mengunci data stok bulan itu; tombolnya muncul mulai hari terakhir bulan.
  const monthClosed = usage ? await isMonthClosed(db, period.from as DateKey) : false;
  const canClose = usage && !monthClosed && today >= period.to;
  const keepView: Record<string, string> = compare
    ? { view: "compare" }
    : usage
      ? { view: "usage", month: period.month }
      : {};
  const locationHref = (id: number) =>
    `/super/stock?${new URLSearchParams({ warehouse: String(id), ...keepView })}`;

  return (
    <>
      <PageHeader title="Stok">
        {/* Spesifikasi 5.3: hanya muncul selama masih ada gudang tanpa riwayat stok. */}
        {withoutHistory.length > 0 && !activeWithoutHistory ? (
          <Button asChild variant="outline" className="h-11 px-fib-2">
            <Link href={`/super/stock/opening?warehouse=${withoutHistory[0].id}`}>
              <PackagePlus aria-hidden />
              Atur stok awal
            </Link>
          </Button>
        ) : null}
        <Button asChild className="h-11 px-fib-3">
          <Link href="/super/stock/shipments/new">
            <Truck aria-hidden />
            Kirim barang
          </Link>
        </Button>
      </PageHeader>

      {/* Satu bilah pilihan: lokasi di kiri, tampilan di kanan. */}
      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedNav
          label="Pilih lokasi"
          active={String(active.id)}
          items={warehouses.map((item) => ({
            key: String(item.id),
            label: item.name,
            href: locationHref(item.id),
            icon: item.type === "central" ? WarehouseIcon : Store,
            badge: lowCounts[String(item.id)],
            badgeLabel: `${lowCounts[String(item.id)]} barang stok rendah`,
          }))}
        />
        <SegmentedNav
          label="Tampilan stok"
          active={viewKey}
          items={[
            { key: "now", label: "Stok saat ini", href: `/super/stock?warehouse=${active.id}` },
            {
              key: "compare",
              label: "Perbandingan 3 hari",
              href: `/super/stock?warehouse=${active.id}&view=compare`,
            },
            {
              key: "usage",
              label: "Pemakaian",
              href: `/super/stock?warehouse=${active.id}&view=usage`,
            },
          ]}
        />
      </div>

      {usage ? (
        <div className="flex flex-wrap items-center justify-between gap-fib-2">
          <MonthForm
            action="/super/stock"
            month={period.month}
            hidden={{ warehouse: String(active.id), view: "usage" }}
          />
          {monthClosed ? (
            <p className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-fib-2 py-fib-1 text-sm text-muted-foreground">
              <Lock className="size-4" aria-hidden />
              {period.label} sudah diakhiri
            </p>
          ) : canClose ? (
            <CloseMonthButton month={period.month} label={period.label} />
          ) : null}
        </div>
      ) : null}

      {activeWithoutHistory ? (
        <div className="flex flex-col gap-fib-2 rounded-xl bg-primary-soft p-fib-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-fib-1 text-sm text-primary">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {active.name} belum punya stok awal. Isi jumlah setiap barang supaya stok mulai
            tercatat.
          </p>
          <Button asChild variant="outline" className="h-11 shrink-0 bg-card px-fib-3">
            <Link href={`/super/stock/opening?warehouse=${active.id}`}>
              <PackagePlus aria-hidden />
              Atur stok awal
            </Link>
          </Button>
        </div>
      ) : null}

      {usage ? (
        <StockUsage
          {...await getStockUsage(db, user, active.id, period.from as DateKey, usageTo)}
          warehouseName={active.name}
          central={active.type === "central"}
          periodLabel={period.label}
        />
      ) : compare ? (
        <StockComparison {...await getStockComparison(db, user, active.id, today)} />
      ) : (
        <>
          <StockSummary rows={rows} showValue opened={!activeWithoutHistory} />
          {/* key: pencarian, filter, dan halaman kembali ke awal saat gudang atau kata kunci diganti */}
          <StockTable
            key={`${active.id}:${initialQuery}:${initialStatus}`}
            rows={rows}
            initialQuery={initialQuery}
            initialStatus={initialStatus}
            warehouseName={active.name}
            showValue
            opened={!activeWithoutHistory}
          />
        </>
      )}
    </>
  );
}

export function StockOverviewSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-56 rounded-lg bg-black/5" />
      <div className="h-32 rounded-xl bg-black/5" />
      <div className="h-96 rounded-xl bg-black/5" />
    </div>
  );
}
