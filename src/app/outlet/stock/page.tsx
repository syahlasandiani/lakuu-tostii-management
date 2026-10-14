import { Suspense } from "react";
import type { Metadata } from "next";

import {
  OutletStockOverview,
  StockOverviewSkeleton,
} from "@/features/stock/components/stock-overview";

export const metadata: Metadata = { title: "Stok" };

export default function OutletStockPage() {
  return (
    <Suspense fallback={<StockOverviewSkeleton />}>
      <OutletStockOverview />
    </Suspense>
  );
}
