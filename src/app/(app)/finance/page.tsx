import { Suspense } from "react";
import type { Metadata } from "next";

import {
  DailyReportOverview,
  DailyReportSkeleton,
} from "@/features/finance/components/daily-report-overview";

export const metadata: Metadata = { title: "Laporan Keuangan" };

export default function FinancePage({ searchParams }: PageProps<"/finance">) {
  return (
    <Suspense fallback={<DailyReportSkeleton />}>
      <DailyReportOverview searchParams={searchParams} />
    </Suspense>
  );
}
