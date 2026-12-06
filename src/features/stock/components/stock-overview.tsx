import Link from "next/link";
import { Download, Info, PackagePlus, Plus, Store, Warehouse as WarehouseIcon } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { formatRupiah } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { IdleStock } from "@/features/stock/components/idle-stock";
import { StockComparison } from "@/features/stock/components/stock-comparison";
import { StockSummary } from "@/features/stock/components/stock-summary";
import { StockTable } from "@/features/stock/components/stock-table";
import { toStockRows } from "@/features/stock/lib/rows";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getStockComparison, getSuperStock } from "@/server/dto/stock";
import { getIdleStock } from "@/server/services/idle-stock";
import { getAverageCosts } from "@/server/services/valuation";
import { warehousesWithoutHistory } from "@/server/services/counts";
import { todayKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Tab Stok untuk Super Admin (spesifikasi 5.3): stok per lokasi beserta nilai rupiahnya.
export async function SuperStockOverview({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  const { warehouse, q, view, status } = await searchParams;
  const compare = view === "compare";
  // Tahap 3 #13: barang yang lama tidak keluar.
  const idle = view === "idle";
  // Kata kunci dari pencarian di bilah atas.
  const initialQuery = typeof q === "string" ? q : "";
  // ?status=restock dari Dashboard: langsung tampilkan barang menipis dan habis.
  const initialStatus = status === "restock" ? "restock" : "all";
  const today = todayKey();

  const warehouses = await db.warehouse.findMany({ orderBy: [{ type: "asc" }, { id: "asc" }] });
  const active = warehouses.find((item) => String(item.id) === warehouse) ?? warehouses[0];
  // Harga rata-rata dihitung sekali untuk semua lokasi (Tahap 2 #9).
  const costs = await getAverageCosts(db, today);
  const [stocks, withoutHistory] = await Promise.all([
    Promise.all(warehouses.map((item) => getSuperStock(db, user, item.id, today, costs))),
    warehousesWithoutHistory(db),
  ]);
  // Nilai persediaan per lokasi menurut harga rata-rata; lokasi tanpa nilai tidak ditampilkan.
  const locationValues = warehouses
    .map((item, index) => ({
      name: item.name,
      value: stocks[index].reduce((sum, row) => sum + Number(row.value ?? 0), 0),
    }))
    .filter((entry) => entry.value !== 0);
  const totalValue = locationValues.reduce((sum, entry) => sum + entry.value, 0);
  const rows = toStockRows(stocks[warehouses.indexOf(active)]);
  // Jumlah barang menipis (di bawah stok minimum) di setiap lokasi, untuk lencana pilihan lokasi.
  const lowCounts = Object.fromEntries(
    warehouses.map((item, index) => [
      String(item.id),
      toStockRows(stocks[index]).filter((row) => row.quantity < row.minStock).length,
    ]),
  );
  const activeWithoutHistory = withoutHistory.some((item) => item.id === active.id);

  const viewKey = compare ? "compare" : idle ? "idle" : "now";
  const keepView: Record<string, string> = viewKey === "now" ? {} : { view: viewKey };
  const locationHref = (id: number) =>
    `/super/stock?${new URLSearchParams({ warehouse: String(id), ...keepView })}`;

  return (
    <>
      <PageHeader title="Stok">
        <a
          href={`/api/export?type=stock&warehouse=${active.id}`}
          aria-label={`Unduh Excel stok ${active.name}`}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
        >
          <Download className="size-4" aria-hidden />
          Unduh Excel
        </a>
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
            <Plus aria-hidden />
            Kirim barang
          </Link>
        </Button>
      </PageHeader>

      {compare || idle ? null : (
        <SummaryStrip
          label="Nilai persediaan per lokasi"
          items={[
            {
              label: "Nilai persediaan",
              value: formatRupiah(totalValue),
              note: "Semua lokasi, harga rata-rata bulan ini",
            },
            ...locationValues.map((entry) => ({
              label: entry.name,
              value: formatRupiah(entry.value),
            })),
          ]}
        />
      )}

      {/* Satu bilah pilihan: lokasi di kiri, tampilan di kanan. */}
      <PageToolbar
        start={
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
        }
        end={
          <SegmentedNav
            label="Tampilan stok"
            active={viewKey}
            items={[
              {
                key: "now",
                label: "Stok saat ini",
                shortLabel: "Saat ini",
                href: `/super/stock?warehouse=${active.id}`,
              },
              {
                key: "compare",
                label: "Perbandingan",
                href: `/super/stock?warehouse=${active.id}&view=compare`,
              },
              {
                key: "idle",
                label: "Tidak bergerak",
                href: `/super/stock?warehouse=${active.id}&view=idle`,
              },
            ]}
          />
        }
      />

      {activeWithoutHistory ? (
        <div className="flex flex-col gap-fib-2 rounded-xl bg-latte p-fib-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-fib-1 text-sm text-latte-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {active.name} belum punya stok awal.
          </p>
          <Button asChild variant="outline" className="h-11 shrink-0 bg-card px-fib-3">
            <Link href={`/super/stock/opening?warehouse=${active.id}`}>
              <PackagePlus aria-hidden />
              Atur stok awal
            </Link>
          </Button>
        </div>
      ) : null}

      {compare ? (
        <StockComparison {...await getStockComparison(db, user, active.id, today)} />
      ) : idle ? (
        <IdleStock
          location={active.name}
          rows={await getIdleStock(db, user, active.id, today, stocks[warehouses.indexOf(active)])}
        />
      ) : (
        <>
          <StockSummary rows={rows} showValue opened={!activeWithoutHistory} />
          {/* key: pencarian, filter, dan halaman kembali ke awal saat gudang atau kata kunci diganti */}
          <StockTable
            key={`${active.id}:${initialQuery}:${initialStatus}`}
            rows={rows}
            initialQuery={initialQuery}
            initialStatus={initialStatus}
            warehouseId={active.id}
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
