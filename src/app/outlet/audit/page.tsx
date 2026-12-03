import { Suspense } from "react";
import type { Metadata } from "next";

import { AuditOverview } from "@/features/audit/components/audit-overview";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Riwayat Aktivitas" };

export default function OutletAuditPage({ searchParams }: PageProps<"/outlet/audit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AuditOverview searchParams={searchParams} area="outlet" />
    </Suspense>
  );
}
