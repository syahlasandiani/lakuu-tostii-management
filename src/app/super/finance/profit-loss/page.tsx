import { Suspense } from "react";
import type { Metadata } from "next";

import { ProfitLossOverview } from "@/features/finance/components/profit-loss-overview";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Laba Rugi" };

export default function ProfitLossPage({ searchParams }: PageProps<"/super/finance/profit-loss">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProfitLossOverview searchParams={searchParams} />
    </Suspense>
  );
}
