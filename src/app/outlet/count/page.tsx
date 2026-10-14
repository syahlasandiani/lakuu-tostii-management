import { Suspense } from "react";
import type { Metadata } from "next";

import { CountOverview } from "@/features/stock/components/count/count-overview";
import { StockOverviewSkeleton } from "@/features/stock/components/stock-overview";

export const metadata: Metadata = { title: "Cek Stok" };

export default function OutletCountPage() {
  return (
    <Suspense fallback={<StockOverviewSkeleton />}>
      <CountOverview />
    </Suspense>
  );
}
