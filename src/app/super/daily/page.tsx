import { Suspense } from "react";
import type { Metadata } from "next";

import { DailyOverview } from "@/features/daily/components/daily-overview";

export const metadata: Metadata = { title: "Laporan Harian" };

export default function DailyPage({ searchParams }: PageProps<"/super/daily">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <DailyOverview searchParams={searchParams} />
    </Suspense>
  );
}
