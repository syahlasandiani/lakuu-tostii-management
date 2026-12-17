import { PackageCheck } from "lucide-react";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { OpeningStockForm } from "@/features/stock/components/opening/opening-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getOpeningStockForm } from "@/server/services/count-queries";
import { todayKey } from "@/server/time";

// Stok awal go-live: hanya untuk gudang yang belum punya stok awal.
export async function OpeningStockOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/stock/opening">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const { warehouse } = await searchParams;
  const data = await getOpeningStockForm(db, user, Number(warehouse) || undefined);
  const today = todayKey();

  if (!data.active) {
    return (
      <>
        <BackLink href="/super/stock">Stok</BackLink>
        <PageHeader title="Atur Stok Awal" />
        <SectionCard>
          <EmptyState plain icon={PackageCheck} title="Semua gudang sudah punya stok awal" />
        </SectionCard>
      </>
    );
  }

  return (
    <>
      <BackLink href="/super/stock">Stok</BackLink>
      <PageHeader title={`Atur Stok Awal ${data.active.name}`} />
      {/* Pilihan gudang di baris pilihan, sama seperti halaman lain, bukan di kepala halaman. */}
      <PageToolbar
        start={
          <SegmentedNav
            label="Pilih gudang"
            active={String(data.active.id)}
            items={data.warehouses.map((item) => ({
              key: String(item.id),
              label: item.name,
              href: `/super/stock/opening?warehouse=${item.id}`,
            }))}
          />
        }
      />
      <OpeningStockForm
        key={data.active.id}
        warehouseId={data.active.id}
        warehouseName={data.active.name}
        items={data.items}
        today={today}
        latest={
          data.active.firstMovement !== null && data.active.firstMovement < today
            ? data.active.firstMovement
            : today
        }
      />
    </>
  );
}
