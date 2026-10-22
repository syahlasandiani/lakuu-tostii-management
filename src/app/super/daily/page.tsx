import { Suspense } from "react";
import type { Metadata } from "next";

import { DailyOverview } from "@/features/daily/components/daily-overview";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Laporan Harian" };

export default function DailyPage({ searchParams }: PageProps<"/super/daily">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DailyOverview searchParams={searchParams} />
    </Suspense>
  );
}
