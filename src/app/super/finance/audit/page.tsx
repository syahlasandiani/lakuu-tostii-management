import { Suspense } from "react";
import type { Metadata } from "next";

import { AuditOverview } from "@/features/finance/components/audit-overview";

export const metadata: Metadata = { title: "Riwayat perubahan" };

export default function AuditPage({ searchParams }: PageProps<"/super/finance/audit">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <AuditOverview searchParams={searchParams} />
    </Suspense>
  );
}
