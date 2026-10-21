import { PackageCheck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { OpeningStockForm } from "@/features/stock/components/opening/opening-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getOpeningStockForm } from "@/server/services/count-queries";
import { todayKey } from "@/server/time";

// Stok awal go-live: hanya untuk gudang yang belum punya riwayat stok sama sekali.
export async function OpeningStockOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/stock/opening">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const { warehouse } = await searchParams;
  const data = await getOpeningStockForm(db, user, Number(warehouse) || undefined);

  if (!data.active) {
    return (
      <>
        <PageHeader title="Atur Stok Awal" />
        <SectionCard>
          <EmptyState
            plain
            icon={PackageCheck}
            title="Semua gudang sudah punya stok awal"
            description="Perubahan stok berikutnya dicatat lewat pembelian, pengiriman, dan Cek Stok."
          />
        </SectionCard>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Atur Stok Awal" description={data.active.name}>
        <WarehouseTabs
          warehouses={data.warehouses.map((item) => ({
            key: String(item.id),
            name: item.name,
            central: item.type === "central",
          }))}
          active={String(data.active.id)}
          basePath="/super/stock/opening"
        />
      </PageHeader>
      <OpeningStockForm
        key={data.active.id}
        warehouseId={data.active.id}
        warehouseName={data.active.name}
        items={data.items}
        today={todayKey()}
      />
    </>
  );
}
