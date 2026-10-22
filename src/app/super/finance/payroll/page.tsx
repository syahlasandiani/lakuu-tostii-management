import { Suspense } from "react";
import type { Metadata } from "next";

import { PayrollOverview } from "@/features/payroll/components/payroll-overview";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Gaji" };

export default function PayrollPage({ searchParams }: PageProps<"/super/finance/payroll">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PayrollOverview searchParams={searchParams} />
    </Suspense>
  );
}
