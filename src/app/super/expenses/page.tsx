import { Suspense } from "react";
import type { Metadata } from "next";

import { ExpensesOverview } from "@/features/finance/components/expenses-overview";

export const metadata: Metadata = { title: "Operasional" };

export default function ExpensesPage({ searchParams }: PageProps<"/super/expenses">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <ExpensesOverview searchParams={searchParams} mode="manage" />
    </Suspense>
  );
}
