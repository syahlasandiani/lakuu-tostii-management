import { Suspense } from "react";
import type { Metadata } from "next";

import { OutletHome } from "@/features/outlet/components/outlet-home";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Dashboard" };

export default function OutletHomePage() {
  return (
    <Suspense fallback={<PageSkeleton variant="card" />}>
      <OutletHome />
    </Suspense>
  );
}
