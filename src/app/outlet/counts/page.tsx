import { Suspense } from "react";
import type { Metadata } from "next";

import { CountOverview } from "@/features/stock/components/count/count-overview";
import { StockOverviewSkeleton } from "@/features/stock/components/stock-overview";

export const metadata: Metadata = { title: "Rekap Stok" };

async function CountContent({
  searchParams,
}: {
  searchParams: PageProps<"/outlet/counts">["searchParams"];
}) {
  const { date } = await searchParams;
  return <CountOverview date={typeof date === "string" ? date : undefined} />;
}

export default function OutletCountsPage({ searchParams }: PageProps<"/outlet/counts">) {
  return (
    <Suspense fallback={<StockOverviewSkeleton />}>
      <CountContent searchParams={searchParams} />
    </Suspense>
  );
}
