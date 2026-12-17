import { Suspense } from "react";
import type { Metadata } from "next";

import {
  DashboardOverview,
  DashboardSkeleton,
} from "@/features/dashboard/components/dashboard-overview";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage({ searchParams }: PageProps<"/super/dashboard">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardOverview searchParams={searchParams} />
    </Suspense>
  );
}
