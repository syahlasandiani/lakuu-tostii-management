import { Suspense } from "react";
import type { Metadata } from "next";

import { OutletDashboard } from "@/features/outlet/components/outlet-dashboard";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Dashboard" };

export default function OutletDashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="card" />}>
      <OutletDashboard />
    </Suspense>
  );
}
