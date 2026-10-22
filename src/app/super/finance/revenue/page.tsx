import { Suspense } from "react";
import type { Metadata } from "next";

import { RevenueRecap } from "@/features/revenue/components/revenue-recap";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Pemasukan" };

export default function SuperRevenuePage({ searchParams }: PageProps<"/super/finance/revenue">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RevenueRecap searchParams={searchParams} />
    </Suspense>
  );
}
