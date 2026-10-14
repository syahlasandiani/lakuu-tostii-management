import { Suspense } from "react";
import type { Metadata } from "next";

import {
  ActivityOverview,
  ActivitySkeleton,
} from "@/features/activities/components/activity-overview";

export const metadata: Metadata = { title: "Activities" };

export default function ActivitiesPage() {
  return (
    <Suspense fallback={<ActivitySkeleton />}>
      <ActivityOverview />
    </Suspense>
  );
}
