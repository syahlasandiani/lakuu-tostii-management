import { Suspense } from "react";
import type { Metadata } from "next";

import { ExpensesOverview } from "@/features/finance/components/expenses-overview";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Operasional" };

// Tab Operasional di Laporan Keuangan: hanya baca. Mencatat biaya di menu Operasional.
export default function FinanceExpensesPage({
  searchParams,
}: PageProps<"/super/finance/expenses">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExpensesOverview searchParams={searchParams} mode="log" />
    </Suspense>
  );
}
