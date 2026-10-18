import { Suspense } from "react";
import type { Metadata } from "next";

import { RevenueRecap } from "@/features/revenue/components/revenue-recap";

export const metadata: Metadata = { title: "Pemasukan" };

export default function SuperRevenuePage({ searchParams }: PageProps<"/super/revenue">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <RevenueRecap searchParams={searchParams} />
    </Suspense>
  );
}
