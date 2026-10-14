import { connection } from "next/server";
import { ClipboardCheck, PackageMinus, TrendingDown, TrendingUp } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { Trend } from "@/components/shared/trend";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { salesChannels } from "@/config/sales-channels";
import { outletWarehouses } from "@/config/warehouses";
import { ChannelChart, IncomeChart } from "@/features/dashboard/components/dashboard-charts";
import { RestockTable } from "@/features/dashboard/components/restock-table";
import { getDummyDashboard, type CountStatus } from "@/features/dashboard/data/dummy";
import { getDummyStock } from "@/features/stock/data/dummy";
import { formatLongDate, formatRupiah, formatShortDate } from "@/lib/format";

type DashboardOverviewProps = Pick<PageProps<"/super/dashboard">, "searchParams">;

const countStatusText: Record<CountStatus, { value: string; hint: string }> = {
  completed: { value: "Selesai", hint: "Sudah diisi hari ini" },
  in_progress: { value: "Sedang diisi", hint: "Batas pukul 23.00" },
  not_started: { value: "Belum diisi", hint: "Batas pukul 23.00" },
};

const DAY = 24 * 60 * 60 * 1000;

export async function DashboardOverview({ searchParams }: DashboardOverviewProps) {
  const { warehouse } = await searchParams;
  const active = outletWarehouses.find((item) => item.slug === warehouse) ?? outletWarehouses[0];
  // Tanggal hari ini harus dihitung saat halaman diminta, bukan saat disiapkan lebih dulu.
  await connection();
  const now = new Date();

  const data = getDummyDashboard(active.slug);
  const stock = getDummyStock(active.slug);
  const restock = stock.filter((row) => row.status !== "in_stock");
  const lowCount = restock.filter((row) => row.status === "low_stock").length;
  const outCount = restock.length - lowCount;

  const incomeToday = data.incomeLast7Days.at(-1) ?? 0;
  const incomeYesterday = data.incomeLast7Days.at(-2) ?? 0;
  const incomeSeries = data.incomeLast7Days.map((value, index, all) => ({
    label: formatShortDate(new Date(now.getTime() - (all.length - 1 - index) * DAY)),
    value,
  }));
  const countStatus = countStatusText[data.countStatus];

  const channelSegments = salesChannels.map((channel) => ({
    label: channel.label,
    value: data.channels[channel.key],
    color: channel.color,
  }));

  return (
    <>
      <PageHeader title={`Dashboard ${active.name}`} description={formatLongDate(now)}>
        <WarehouseTabs
          warehouses={outletWarehouses.map((item) => ({ key: item.slug, name: item.name }))}
          active={active.slug}
          basePath="/super/dashboard"
        />
      </PageHeader>

      <section
        aria-label="Ringkasan hari ini"
        className="grid grid-cols-2 gap-fib-2 xl:grid-cols-4"
      >
        <StatCard
          label="Pemasukan hari ini"
          value={formatRupiah(incomeToday)}
          icon={TrendingUp}
          footer={<Trend current={incomeToday} previous={incomeYesterday} label="dari kemarin" />}
        />
        <StatCard
          label="Pengeluaran hari ini"
          value={formatRupiah(data.expensesToday)}
          icon={TrendingDown}
          footer={
            <Trend
              current={data.expensesToday}
              previous={data.expensesYesterday}
              label="dari kemarin"
              invert
            />
          }
        />
        <StatCard
          label="Perlu diisi ulang"
          value={`${restock.length} barang`}
          icon={PackageMinus}
          footer={
            <p className="text-xs text-muted-foreground">
              {lowCount} stok rendah · {outCount} habis
            </p>
          }
        />
        <StatCard
          label="Cek stok hari ini"
          value={countStatus.value}
          icon={ClipboardCheck}
          footer={<p className="text-xs text-muted-foreground">{countStatus.hint}</p>}
        />
      </section>

      {/* Grafik dibagi menurut golden ratio (61,8% : 38,2%). */}
      <div className="grid gap-fib-3 xl:grid-cols-[61.8fr_38.2fr]">
        <SectionCard
          title="Pemasukan 7 hari terakhir"
          action={
            <p className="text-sm text-muted-foreground">
              Total {formatRupiah(data.incomeLast7Days.reduce((sum, value) => sum + value, 0))}
            </p>
          }
        >
          <IncomeChart data={incomeSeries} />
        </SectionCard>
        <SectionCard title="Pemasukan hari ini per kanal">
          <ChannelChart segments={channelSegments} />
        </SectionCard>
      </div>

      <RestockTable rows={restock} stockHref="/super/stock" />
    </>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-64 rounded-lg bg-black/5" />
      <div className="grid grid-cols-2 gap-fib-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((key) => (
          <div key={key} className="h-32 rounded-xl bg-black/5" />
        ))}
      </div>
      <div className="h-80 rounded-xl bg-black/5" />
    </div>
  );
}
