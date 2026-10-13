import { Suspense } from "react";
import type { Metadata } from "next";

import {
  StockOverview,
  StockOverviewSkeleton,
} from "@/features/stock/components/stock-overview";

export const metadata: Metadata = { title: "Kelola Stok" };

export default function StockPage({ searchParams }: PageProps<"/stock">) {
  return (
    <Suspense fallback={<StockOverviewSkeleton />}>
      <StockOverview searchParams={searchParams} />
    </Suspense>
  );
}
