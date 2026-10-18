"use client";

import { AreaChart, type AreaChartPoint } from "@/components/charts/area-chart";
import { formatCompactRupiah, formatRupiah } from "@/lib/format";

// Pembungkus di sisi browser: fungsi format tidak bisa dikirim dari komponen server.
export function RevenueChart({ data }: { data: AreaChartPoint[] }) {
  return (
    <AreaChart
      data={data}
      seriesName="Pemasukan"
      formatValue={formatRupiah}
      formatAxis={formatCompactRupiah}
    />
  );
}
