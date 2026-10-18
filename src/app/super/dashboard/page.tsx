import { Suspense } from "react";
import type { Metadata } from "next";

import {
  DashboardOverview,
  DashboardSkeleton,
} from "@/features/dashboard/components/dashboard-overview";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardOverview />
    </Suspense>
  );
}
