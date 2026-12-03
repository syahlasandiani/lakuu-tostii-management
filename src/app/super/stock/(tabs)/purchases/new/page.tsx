import { Suspense } from "react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/shared/back-link";
import { PurchaseForm } from "@/features/purchases/components/purchase-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getPurchaseFormOptions } from "@/server/services/purchase-queries";
import { todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Catat Pembelian" };

async function NewPurchase() {
  const user = await requirePageUser("super_admin");
  const today = todayKey();
  const options = await getPurchaseFormOptions(db, user, today);
  return <PurchaseForm options={options} initial={null} today={today} />;
}

export default function NewPurchasePage() {
  return (
    <>
      <BackLink href="/super/stock/purchases">Semua pembelian</BackLink>
      <PageHeader title="Catat Pembelian" />
      <Suspense fallback={<PageSkeleton />}>
        <NewPurchase />
      </Suspense>
    </>
  );
}
