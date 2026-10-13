import { connection } from "next/server";

import { PageHeader } from "@/components/layout/page-header";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { outletWarehouses } from "@/config/warehouses";
import { formatLongDate } from "@/lib/format";
import { CountForm } from "@/features/stock/components/count/count-form";
import { StockSectionTabs } from "@/features/stock/components/stock-section-tabs";
import { getDummyCountItems } from "@/features/stock/data/dummy";

type CountOverviewProps = Pick<PageProps<"/stock/count">, "searchParams">;


export async function CountOverview({ searchParams }: CountOverviewProps) {
  const { warehouse } = await searchParams;
  const active =
    outletWarehouses.find((item) => item.slug === warehouse) ?? outletWarehouses[0];
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const today = formatLongDate(new Date());

  return (
    <>
      <StockSectionTabs />
      <PageHeader
        title={`Cek Stok Harian ${active.name}`}
        description={today}
      >
        <WarehouseTabs
          warehouses={outletWarehouses}
          active={active.slug}
          basePath="/stock/count"
        />
      </PageHeader>
      {/* key: isian kembali kosong saat gudang diganti */}
      <CountForm
        key={active.slug}
        items={getDummyCountItems(active.slug)}
        warehouseName={active.name}
      />
    </>
  );
}
