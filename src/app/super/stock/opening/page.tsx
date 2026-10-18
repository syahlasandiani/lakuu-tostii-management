import { Suspense } from "react";
import type { Metadata } from "next";

import { OpeningStockOverview } from "@/features/stock/components/opening/opening-overview";
import { StockOverviewSkeleton } from "@/features/stock/components/stock-overview";

export const metadata: Metadata = { title: "Atur stok awal" };

export default function OpeningStockPage({ searchParams }: PageProps<"/super/stock/opening">) {
  return (
    <Suspense fallback={<StockOverviewSkeleton />}>
      <OpeningStockOverview searchParams={searchParams} />
    </Suspense>
  );
}
