import { Suspense } from "react";
import type { Metadata } from "next";

import { PayrollOverview } from "@/features/payroll/components/payroll-overview";

export const metadata: Metadata = { title: "Gaji" };

export default function PayrollPage({ searchParams }: PageProps<"/super/finance/payroll">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <PayrollOverview searchParams={searchParams} />
    </Suspense>
  );
}
