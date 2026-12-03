import { Suspense } from "react";
import type { Metadata } from "next";

import { UsageOverview, UsageOverviewSkeleton } from "@/features/stock/components/usage-overview";

export const metadata: Metadata = { title: "Pemakaian" };

export default function UsagePage({ searchParams }: PageProps<"/super/stock/usage">) {
  return (
    <Suspense fallback={<UsageOverviewSkeleton />}>
      <UsageOverview searchParams={searchParams} />
    </Suspense>
  );
}
