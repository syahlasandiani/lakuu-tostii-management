import Link from "next/link";
import { Download, Info, PackagePlus, Plus, Store, Warehouse as WarehouseIcon } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { formatRupiah } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { StockComparison } from "@/features/stock/components/stock-comparison";
import { StockTable } from "@/features/stock/components/stock-table";
import { toStockRows } from "@/features/stock/lib/rows";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getStockComparison, getSuperStock } from "@/server/dto/stock";
import { getAverageCosts } from "@/server/services/valuation";
import { warehousesWithoutOpening } from "@/server/services/counts";
import { todayKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Tab Stok untuk Super Admin (spesifikasi 5.3): stok per lokasi beserta nilai rupiahnya.
export async function SuperStockOverview({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  const { warehouse, q, view, status } = await searchParams;
  const compare = view === "compare";
  // Kata kunci dari pencarian di bilah atas.
  const initialQuery = typeof q === "string" ? q : "";
  // ?status=restock dari Dashboard: langsung tampilkan barang menipis dan habis.
  const initialStatus = status === "restock" ? "restock" : "all";
  const today = todayKey();

  const warehouses = await db.warehouse.findMany({ orderBy: [{ type: "asc" }, { id: "asc" }] });
  const active = warehouses.find((item) => String(item.id) === warehouse) ?? warehouses[0];
  // Harga rata-rata dihitung sekali untuk semua lokasi (Tahap 2 #9).
  const costs = await getAverageCosts(db, today);
  const [stocks, withoutOpening] = await Promise.all([
    Promise.all(warehouses.map((item) => getSuperStock(db, user, item.id, today, costs))),
    warehousesWithoutOpening(db),
  ]);
  // Nilai persediaan per lokasi menurut harga rata-rata, ditulis langsung di pilihan lokasi.
  const locationValues = stocks.map((rows) =>
    rows.reduce((sum, row) => sum + Number(row.value ?? 0), 0),
  );
  const totalValue = locationValues.reduce((sum, value) => sum + value, 0);
  const rows = toStockRows(stocks[warehouses.indexOf(active)]);
  // Barang stok rendah atau habis di setiap lokasi, untuk lencana pilihan lokasi. Sama dengan isi
  // tabel bila filter "Stok rendah dan habis" dipilih; lokasi tanpa stok awal belum dihitung.
  const restock = warehouses.map((item, index) => {
    if (withoutOpening.some((entry) => entry.id === item.id)) return { low: 0, out: 0 };
    const statuses = toStockRows(stocks[index]).map((row) => row.status);
    return {
      low: statuses.filter((status) => status === "low_stock").length,
      out: statuses.filter((status) => status === "out_of_stock").length,
    };
  });
  const activeWithoutOpening = withoutOpening.some((item) => item.id === active.id);

  const viewKey = compare ? "compare" : "now";
  const keepView: Record<string, string> = compare ? { view: "compare" } : {};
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
        {/* Spesifikasi 5.3: hanya muncul selama masih ada gudang tanpa stok awal. */}
        {withoutOpening.length > 0 && !activeWithoutOpening ? (
          <Button asChild variant="outline" className="h-11 px-fib-2">
            <Link href={`/super/stock/opening?warehouse=${withoutOpening[0].id}`}>
              <PackagePlus aria-hidden />
              Atur stok awal
            </Link>
          </Button>
        ) : null}
        <Button asChild className="h-11 px-fib-3">
          <Link href="/super/stock/shipments/new">
            <Plus aria-hidden />
            Siapkan kiriman
          </Link>
        </Button>
      </PageHeader>
      <SectionTabs section="stock" />

      {/* Satu bilah pilihan: lokasi beserta nilai stoknya di kiri, tampilan di kanan. */}
      <PageToolbar
        start={
          <div className="flex flex-wrap items-center gap-fib-3">
            <SegmentedNav
              label="Pilih lokasi"
              active={String(active.id)}
              items={warehouses.map((item, index) => {
                const { low, out } = restock[index];
                return {
                  key: String(item.id),
                  label: item.name,
                  note:
                    locationValues[index] !== 0 ? formatRupiah(locationValues[index]) : undefined,
                  href: locationHref(item.id),
                  icon: item.type === "central" ? WarehouseIcon : Store,
                  badge: low + out,
                  badgeTone: out > 0 ? ("danger" as const) : ("warning" as const),
                  badgeLabel: [
                    out > 0 ? `${out} barang habis` : "",
                    low > 0 ? `${low} barang stok rendah` : "",
                  ]
                    .filter(Boolean)
                    .join(", "),
                };
              })}
            />
            <p className="text-sm text-muted-foreground">
              Total{" "}
              <span className="font-semibold text-foreground">{formatRupiah(totalValue)}</span>
            </p>
          </div>
        }
        end={
          <SegmentedNav
            label="Tampilan stok"
            active={viewKey}
            items={[
              {
                key: "now",
                label: "Stok saat ini",
                href: `/super/stock?warehouse=${active.id}`,
              },
              {
                key: "compare",
                label: "Perbandingan",
                href: `/super/stock?warehouse=${active.id}&view=compare`,
              },
            ]}
          />
        }
      />

      {activeWithoutOpening ? (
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
      ) : (
        <>
          {/* key: pencarian, filter, dan halaman kembali ke awal saat gudang atau kata kunci diganti */}
          <StockTable
            key={`${active.id}:${initialQuery}:${initialStatus}`}
            title={`Barang di ${active.name}`}
            rows={rows}
            initialQuery={initialQuery}
            initialStatus={initialStatus}
            warehouseId={active.id}
            showValue
            opened={!activeWithoutOpening}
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
