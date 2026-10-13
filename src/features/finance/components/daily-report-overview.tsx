import { connection } from "next/server";

import { PageHeader } from "@/components/layout/page-header";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { outletWarehouses } from "@/config/warehouses";
import { DailyReportForm } from "@/features/finance/components/daily-report-form";
import { expenseCategories, getDummyReport } from "@/features/finance/data/dummy";
import { formatLongDate } from "@/lib/format";

type DailyReportOverviewProps = Pick<PageProps<"/finance">, "searchParams">;

export async function DailyReportOverview({ searchParams }: DailyReportOverviewProps) {
  const { warehouse } = await searchParams;
  const active =
    outletWarehouses.find((item) => item.slug === warehouse) ?? outletWarehouses[0];
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const today = formatLongDate(new Date());

  return (
    <>
      <PageHeader title={`Laporan Harian ${active.name}`} description={today}>
        <WarehouseTabs
          warehouses={outletWarehouses}
          active={active.slug}
          basePath="/finance"
        />
      </PageHeader>
      {/* key: isian kembali ke awal saat outlet diganti */}
      <DailyReportForm
        key={active.slug}
        initial={getDummyReport(active.slug)}
        categories={expenseCategories}
        warehouseName={active.name}
      />
    </>
  );
}

export function DailyReportSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-64 rounded-lg bg-black/5" />
      <div className="h-28 rounded-xl bg-black/5" />
      <div className="h-96 rounded-xl bg-black/5" />
    </div>
  );
}
