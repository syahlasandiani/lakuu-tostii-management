import { Suspense } from "react";
import type { Metadata } from "next";

import { ExpensesOverview } from "@/features/finance/components/expenses-overview";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Operasional" };

export default function ExpensesPage({ searchParams }: PageProps<"/super/expenses">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExpensesOverview searchParams={searchParams} mode="manage" />
    </Suspense>
  );
}
