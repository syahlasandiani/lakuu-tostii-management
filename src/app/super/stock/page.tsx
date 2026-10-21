import { Suspense } from "react";
import type { Metadata } from "next";

import {
  StockOverviewSkeleton,
  SuperStockOverview,
} from "@/features/stock/components/stock-overview";

export const metadata: Metadata = { title: "Stok" };

export default function SuperStockPage({ searchParams }: PageProps<"/super/stock">) {
  return (
    <Suspense fallback={<StockOverviewSkeleton />}>
      <SuperStockOverview searchParams={searchParams} />
    </Suspense>
  );
}
