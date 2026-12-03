import { Suspense } from "react";
import type { Metadata } from "next";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { StocktakeOverview } from "@/features/stock/components/stocktake/stocktake-overview";

export const metadata: Metadata = { title: "Opname Pusat" };

export default function StocktakePage({ searchParams }: PageProps<"/super/stock/stocktake">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StocktakeOverview searchParams={searchParams} />
    </Suspense>
  );
}
