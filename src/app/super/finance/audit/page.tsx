import { Suspense } from "react";
import type { Metadata } from "next";

import { AuditOverview } from "@/features/finance/components/audit-overview";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Riwayat Aktivitas" };

export default function AuditPage({ searchParams }: PageProps<"/super/finance/audit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AuditOverview searchParams={searchParams} />
    </Suspense>
  );
}
