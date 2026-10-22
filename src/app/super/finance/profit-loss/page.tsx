import { Suspense } from "react";
import type { Metadata } from "next";

import { ProfitLossOverview } from "@/features/finance/components/profit-loss-overview";

export const metadata: Metadata = { title: "Laba rugi" };

export default function ProfitLossPage({ searchParams }: PageProps<"/super/finance/profit-loss">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <ProfitLossOverview searchParams={searchParams} />
    </Suspense>
  );
}
