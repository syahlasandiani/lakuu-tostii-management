import { Suspense } from "react";
import type { Metadata } from "next";

import { ExpensesOverview } from "@/features/finance/components/expenses-overview";

export const metadata: Metadata = { title: "Operasional" };

// Tab Operasional di Laporan Keuangan: hanya baca. Mencatat biaya di menu Operasional.
export default function FinanceExpensesPage({
  searchParams,
}: PageProps<"/super/finance/expenses">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <ExpensesOverview searchParams={searchParams} mode="log" />
    </Suspense>
  );
}
