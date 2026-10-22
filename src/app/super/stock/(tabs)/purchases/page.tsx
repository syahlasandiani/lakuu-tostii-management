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
  const payer = typeof params.payer === "string" ? params.payer : "";

  const [rows, payers] = await Promise.all([
    listPurchases(db, user, {
      from,
      to,
      paidById: payer ? Number(payer) : undefined,
    }),
    db.user.findMany({
      where: { role: "super_admin" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <PurchaseList rows={rows} month={month} monthLabel={label} payers={payers} payer={payer} />
  );
}

export default function PurchasesPage({ searchParams }: PageProps<"/super/stock/purchases">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Purchases searchParams={searchParams} />
    </Suspense>
  );
}
