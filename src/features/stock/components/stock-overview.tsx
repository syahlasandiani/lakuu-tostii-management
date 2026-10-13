import { PageHeader } from "@/components/layout/page-header";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { warehouses } from "@/config/warehouses";
import { StockSectionTabs } from "@/features/stock/components/stock-section-tabs";
import { StockSummary } from "@/features/stock/components/stock-summary";
import { StockTable } from "@/features/stock/components/stock-table";
import { getDummyStock } from "@/features/stock/data/dummy";

type StockOverviewProps = Pick<PageProps<"/stock">, "searchParams">;

// Bagian halaman yang bergantung pada gudang terpilih di URL (?warehouse=...).
export async function StockOverview({ searchParams }: StockOverviewProps) {
  const { warehouse, q } = await searchParams;
  // Kata kunci dari pencarian di bilah atas.
  const initialQuery = typeof q === "string" ? q : "";
  const active =
    warehouses.find((item) => item.slug === warehouse) ?? warehouses[0];
  const rows = getDummyStock(active.slug);

  return (
    <>
      <StockSectionTabs />
      <PageHeader title={`Stok ${active.name}`}>
        <WarehouseTabs warehouses={warehouses} active={active.slug} basePath="/stock" />
      </PageHeader>
      <StockSummary rows={rows} />
      {/* key: pencarian, filter, dan halaman kembali ke awal saat gudang atau kata kunci diganti */}
      <StockTable
        key={`${active.slug}:${initialQuery}`}
        rows={rows}
        initialQuery={initialQuery}
        warehouseName={active.name}
      />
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
