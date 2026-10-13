"use client";

import { AreaChart, type AreaChartPoint } from "@/components/charts/area-chart";
import { DonutChart, type DonutSegment } from "@/components/charts/donut-chart";
import { formatCompactRupiah, formatRupiah } from "@/lib/format";

// Pembungkus di sisi browser: fungsi format tidak bisa dikirim dari komponen server.
export function IncomeChart({ data }: { data: AreaChartPoint[] }) {
  return (
    <AreaChart
      data={data}
      seriesName="Pemasukan"
      formatValue={formatRupiah}
      formatAxis={formatCompactRupiah}
    />
  );
}

export function ChannelChart({ segments }: { segments: DonutSegment[] }) {
  return (
    <DonutChart
      segments={segments}
      totalLabel="Total hari ini"
      formatValue={formatRupiah}
      formatCenter={formatCompactRupiah}
    />
  );
}
