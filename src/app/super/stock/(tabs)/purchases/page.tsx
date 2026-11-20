import { Suspense } from "react";
import type { Metadata } from "next";

import { PurchaseList } from "@/features/purchases/components/purchase-list";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listPurchases } from "@/server/services/purchase-queries";
import { monthFromParam } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Pembelian" };

async function Purchases({
  searchParams,
}: Pick<PageProps<"/super/stock/purchases">, "searchParams">) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const { month, from, to, label } = monthFromParam(params.month);
  const rows = await listPurchases(db, user, { from, to });
  return <PurchaseList rows={rows} month={month} monthLabel={label} />;
}

export default function PurchasesPage({ searchParams }: PageProps<"/super/stock/purchases">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Purchases searchParams={searchParams} />
    </Suspense>
  );
}
