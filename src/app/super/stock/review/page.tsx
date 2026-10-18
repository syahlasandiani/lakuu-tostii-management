import { Suspense } from "react";
import type { Metadata } from "next";

import { ReviewList } from "@/features/stock/components/review/review-list";
import { StockOverviewSkeleton } from "@/features/stock/components/stock-overview";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listPendingAdjustments } from "@/server/services/counts";

export const metadata: Metadata = { title: "Tinjau penyesuaian" };

async function Review() {
  const user = await requirePageUser("super_admin");
  return <ReviewList rows={await listPendingAdjustments(db, user)} />;
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<StockOverviewSkeleton />}>
      <Review />
    </Suspense>
  );
}
